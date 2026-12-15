/**
 * The chat API: one module, one call. Paths are the API's own (`/api/chat`), served by the
 * same origin the page came from unless `VITE_API_URL` overrides it.
 */

import { env } from "../env";

export const EMOJI_LEVELS = ["none", "low", "normal", "high"] as const;

export type EmojiLevel = (typeof EMOJI_LEVELS)[number];

export interface ChatMessage {
  readonly id: string;
  readonly role: "user" | "liana";
  readonly text: string;
}

interface ChatApiReply {
  readonly reply: string;
  readonly session_id: string;
}

export class ChatError extends Error {
  readonly kind: "conversation-ended" | "timeout" | "failed";

  constructor(kind: ChatError["kind"], message: string) {
    super(message);
    this.name = "ChatError";
    this.kind = kind;
  }
}

const detail = async (response: Response): Promise<string> => {
  try {
    const body: unknown = await response.json();
    const maybe = body as { detail?: unknown };
    if (typeof maybe.detail === "string" && maybe.detail.trim() !== "") {
      return maybe.detail;
    }
  } catch {
    // A body that is not JSON says nothing usable; the status below speaks.
  }
  return `La requête a échoué (${response.status}).`;
};

export const sendChatMessage = async (
  message: string,
  sessionId: string | null,
  emojiLevel: EmojiLevel
): Promise<ChatApiReply> => {
  let response: Response;
  try {
    response = await fetch(`${env.VITE_API_URL}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message,
        session_id: sessionId,
        emoji_level: emojiLevel,
      }),
    });
  } catch {
    throw new ChatError("failed", "Impossible de joindre L'IAna. Vérifiez votre connexion.");
  }
  if (!response.ok) {
    const message = await detail(response);
    throw new ChatError(
      response.status === 409 ? "conversation-ended" : response.status === 504 ? "timeout" : "failed",
      message
    );
  }
  const body = (await response.json()) as ChatApiReply;
  return { reply: body.reply, session_id: body.session_id };
};
