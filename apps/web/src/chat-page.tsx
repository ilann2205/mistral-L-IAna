/**
 * The chat page: L'IAna's conversation, her tagline, and the one setting she takes, the emoji
 * level. The session id and the setting live in localStorage, so a reload finds the conversation
 * again; everything else is server state.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import {
  EMOJI_LEVELS,
  ChatError,
  sendChatMessage,
  type ChatMessage,
  type EmojiLevel,
} from "./api/chat";

const SESSION_KEY = "liana.session-id";
const EMOJI_KEY = "liana.emoji-level";

const EMOJI_LABELS: Record<EmojiLevel, string> = {
  none: "Aucun emoji",
  low: "Emojis sobres",
  normal: "Emojis normaux",
  high: "Emojis expressifs",
};

const TAGLINE = "Polyvalente · Calme · Soignée · Efficace";

const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `m-${Date.now()}-${Math.random().toString(36).slice(2)}`;

const readStored = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeStored = (key: string, value: string): void => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // A browser that refuses storage keeps the conversation for this page view only.
  }
};

const readEmojiLevel = (): EmojiLevel => {
  const stored = readStored(EMOJI_KEY);
  return stored !== null && (EMOJI_LEVELS as readonly string[]).includes(stored)
    ? (stored as EmojiLevel)
    : "normal";
};

interface BubbleProps {
  readonly message: ChatMessage;
}

const Bubble = ({ message }: BubbleProps) => (
  <div className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
    <div
      className={
        message.role === "user"
          ? "max-w-[80%] rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2.5 text-sm leading-relaxed text-white"
          : "max-w-[80%] rounded-2xl rounded-bl-sm bg-white px-4 py-2.5 text-sm leading-relaxed text-slate-800 shadow-sm ring-1 ring-slate-200"
      }
    >
      {message.role === "liana" && (
        <p className="mb-1 text-xs font-semibold text-indigo-600">L'IAna</p>
      )}
      <p className="whitespace-pre-wrap">{message.text}</p>
    </div>
  </div>
);

export const ChatPage = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [emojiLevel, setEmojiLevel] = useState<EmojiLevel>("normal");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionId = useRef<string | null>(null);
  const bottom = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    sessionId.current = readStored(SESSION_KEY);
    setEmojiLevel(readEmojiLevel());
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  const send = useCallback(async () => {
    const text = draft.trim();
    if (text === "" || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setDraft("");
    setMessages((current) => [...current, { id: newId(), role: "user", text }]);
    try {
      const reply = await sendChatMessage(text, sessionId.current, emojiLevel);
      sessionId.current = reply.session_id;
      writeStored(SESSION_KEY, reply.session_id);
      setMessages((current) => [...current, { id: newId(), role: "liana", text: reply.reply }]);
    } catch (caught) {
      if (caught instanceof ChatError && caught.kind === "conversation-ended") {
        sessionId.current = null;
        try {
          window.localStorage.removeItem(SESSION_KEY);
        } catch {
          // Storage refused: the next message simply starts a fresh session all the same.
        }
      }
      setError(
        caught instanceof Error
          ? caught.message
          : "La conversation avec L'IAna a échoué. Réessayez dans un instant."
      );
    } finally {
      setBusy(false);
    }
  }, [busy, draft, emojiLevel]);

  const startOver = useCallback(() => {
    sessionId.current = null;
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // Storage refused: the ref alone still starts a fresh session.
    }
    setMessages([]);
    setError(null);
  }, []);

  const changeEmojiLevel = useCallback((level: EmojiLevel) => {
    setEmojiLevel(level);
    writeStored(EMOJI_KEY, level);
  }, []);

  return (
    <main className="flex min-h-full flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-6 py-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">L'IAna</h1>
            <p className="text-xs text-slate-500">{TAGLINE}</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-600" htmlFor="emoji-level">
              Niveau d'emojis
              <select
                id="emoji-level"
                value={emojiLevel}
                onChange={(event) => changeEmojiLevel(event.target.value as EmojiLevel)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:outline-none"
              >
                {EMOJI_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {EMOJI_LABELS[level]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={startOver}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 transition hover:bg-slate-100"
            >
              Nouvelle conversation
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 overflow-y-auto px-6 py-6">
        {messages.length === 0 && !busy && (
          <div className="mx-auto mt-16 max-w-md rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
            <p className="text-3xl">🌾</p>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Bonjour, je suis L'IAna.
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Posez-moi une question, confiez-moi un texte à soigner ou une idée à structurer :
              je réponds avec calme et précision.
            </p>
          </div>
        )}
        {messages.map((message) => (
          <Bubble key={message.id} message={message} />
        ))}
        {busy && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm bg-white px-4 py-2.5 text-sm text-slate-500 shadow-sm ring-1 ring-slate-200">
              L'IAna réfléchit…
            </div>
          </div>
        )}
        {error !== null && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            {error}
          </div>
        )}
        <div ref={bottom} />
      </div>

      <footer className="border-t border-slate-200 bg-white">
        <form
          className="mx-auto flex max-w-3xl items-end gap-3 px-6 py-4"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            rows={Math.min(4, Math.max(1, draft.split("\n").length))}
            placeholder="Écrivez à L'IAna…"
            aria-label="Message pour L'IAna"
            className="max-h-40 flex-1 resize-none rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || draft.trim() === ""}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            Envoyer
          </button>
        </form>
      </footer>
    </main>
  );
};
