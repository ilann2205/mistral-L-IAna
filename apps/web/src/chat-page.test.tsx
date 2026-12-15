import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { ChatPage } from "./chat-page";
import { ChatError, sendChatMessage } from "./api/chat";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("sendChatMessage", () => {
  test("posts the message, the session and the level, and reads the reply", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(
        JSON.stringify({ reply: "Bonjour !", session_id: "s-1" }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch;
    try {
      const reply = await sendChatMessage("bonjour", null, "low");

      expect(reply).toEqual({ reply: "Bonjour !", session_id: "s-1" });
      expect(calls.length).toBe(1);
      expect(calls[0].url).toBe("/api/chat");
      expect(JSON.parse(String(calls[0].init.body))).toEqual({
        message: "bonjour",
        session_id: null,
        emoji_level: "low",
      });
    } finally {
      globalThis.fetch = original;
    }
  });

  test("a 409 reads as a conversation that has ended", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ detail: "Cette conversation est terminée." }), {
        status: 409,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;
    try {
      await sendChatMessage("bonjour", "s-gone", "normal").catch((error: unknown) => {
        expect(error).toBeInstanceOf(ChatError);
        expect((error as ChatError).kind).toBe("conversation-ended");
      });
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("the chat page", () => {
  test("sends the draft and shows L'IAna's reply with the chosen level", async () => {
    const bodies: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(String(init?.body));
      return new Response(
        JSON.stringify({ reply: "Avec plaisir !", session_id: "s-2" }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch;
    try {
      render(<ChatPage />);

      const input = await screen.findByLabelText("Message pour L'IAna");
      fireEvent.change(input, { target: { value: "bonjour L'IAna" } });

      await waitFor(() => expect((input as HTMLTextAreaElement).value).toContain("bonjour"));
      (screen.getByRole("button", { name: "Envoyer" }) as HTMLButtonElement).click();

      await screen.findByText("Avec plaisir !");
      await waitFor(() => expect(bodies[0]).toContain('"emoji_level":"normal"'));
      expect(JSON.parse(bodies[0]).session_id).toBe(null);
    } finally {
      globalThis.fetch = original;
    }
  });

  test("a reply's session id is kept, so the next message continues the conversation", async () => {
    const bodies: string[] = [];
    const original = globalThis.fetch;
    let call = 0;
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      call += 1;
      bodies.push(String(init?.body));
      return new Response(
        JSON.stringify({ reply: `réponse ${call}`, session_id: "s-keep" }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch;
    try {
      render(<ChatPage />);

      const type = async (text: string) => {
        const input = screen.getByLabelText("Message pour L'IAna");
        fireEvent.change(input, { target: { value: text } });
        await waitFor(() => expect((input as HTMLTextAreaElement).value).toContain(text));
        (screen.getByRole("button", { name: "Envoyer" }) as HTMLButtonElement).click();
        await screen.findByText(`réponse ${call}`);
      };

      await type("première");
      await type("seconde");

      expect(JSON.parse(bodies[1]).session_id).toBe("s-keep");
    } finally {
      globalThis.fetch = original;
    }
  });
});
