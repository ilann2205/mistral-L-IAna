"""One turn of the conversation with L'IAna: the user's message in, her reply out."""

import os
from pathlib import Path
from typing import Literal

from env.agents import env as agent_env
from env.mistral import env as mistral_env
from fastapi import APIRouter, HTTPException
from mistralai import agents
from pydantic import BaseModel, Field

from utils.mistral import MistralNotConfiguredError

router = APIRouter()

EmojiLevel = Literal["none", "low", "normal", "high"]

# The persona reads this tag at the top of every message (see the agent's `instructions.md`), so a
# level change applies to the very next reply, mid-session included.
EMOJI_TAG = "[emojis:{level}]"

_EMOJI_LEVELS = ("none", "low", "normal", "high")

# A turn that outlives this wait comes back as `Running`: the API answers 504 and the turn goes on.
TURN_TIMEOUT_SECONDS = 120.0


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=8000)
    session_id: str | None = None
    emoji_level: EmojiLevel = "normal"


class ChatResponse(BaseModel):
    reply: str
    session_id: str


def app_api_key() -> str:
    """The credential the API reaches the control plane with, read per request.

    The platform mounts a rotating token at ``MISTRAL_SA_TOKEN_PATH`` on a deployed worker;
    ``MISTRAL_API_KEY`` serves everywhere else, the local dev gateway included.
    """
    token_path = os.environ.get("MISTRAL_SA_TOKEN_PATH")
    if token_path:
        return Path(token_path).read_text(encoding="utf-8").strip()
    if not mistral_env.mistral_api_key:
        raise MistralNotConfiguredError(
            "Neither MISTRAL_API_KEY nor MISTRAL_SA_TOKEN_PATH is configured"
        )
    return mistral_env.mistral_api_key


def tagged_message(message: str, emoji_level: EmojiLevel) -> str:
    return f"{EMOJI_TAG.format(level=emoji_level)} {message}"


def _liana() -> agents.Agent:
    try:
        return agents.Agent.load_from(
            agent_name=agent_env.agent_name,
            server_url=mistral_env.mistral_base_url,
            api_key=app_api_key(),
        )
    except MistralNotConfiguredError as error:
        raise HTTPException(
            status_code=503,
            detail="L'IAna n'est pas encore connectée à son modèle. Configurez l'identifiant Mistral de l'application.",
        ) from error


def _reply_of(state: agents.TurnState) -> str | None:
    if isinstance(state, (agents.Completed, agents.Blocked)):
        return state.text
    return None


@router.post(
    "",
    operation_id="send_chat_message",
    summary="Send a message to L'IAna and get her reply",
    responses={504: {"description": "The turn is still running past the wait"}},
)
async def send_message(request: ChatRequest) -> ChatResponse:
    liana = _liana()
    try:
        if request.session_id:
            session = liana.session(request.session_id)
        else:
            session = await liana.start_session()
        state = await session.run(
            tagged_message(request.message, request.emoji_level),
            timeout=TURN_TIMEOUT_SECONDS,
        )
        if isinstance(state, agents.Busy):
            state = await state.turn.result(timeout=TURN_TIMEOUT_SECONDS)
    except agents.SessionTerminatedError as error:
        raise HTTPException(
            status_code=409,
            detail="Cette conversation est terminée. Ouvrez une nouvelle conversation pour continuer.",
        ) from error
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(
            status_code=502,
            detail=f"La conversation avec L'IAna a échoué : {error}",
        ) from error
    reply = _reply_of(state)
    if reply is None or not reply.strip():
        raise HTTPException(
            status_code=504,
            detail="L'IAna n'a pas répondu à temps. Le tour continue en arrière-plan : réessayez dans un instant.",
        )
    return ChatResponse(reply=reply, session_id=state.session_id)
