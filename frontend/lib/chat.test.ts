import { describe, expect, it, vi } from "vitest";
import { ChatError, MAX_HISTORY, recentHistory, sendChat, type ChatMessage } from "./chat";
import { emptyValues } from "./documents";

const values = { ...emptyValues(), effectiveDate: "2026-12-29" };
const messages = [{ role: "user" as const, content: "Acme and Globex" }];
const json = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

describe("sendChat", () => {
  it("posts the history, values and date and returns the result", async () => {
    const result = { reply: "Who signs?", values: { ...values, governingLaw: "Delaware" } };
    const fetchImpl = json(200, result);
    await expect(sendChat(messages, values, "2026-12-29", fetchImpl)).resolves.toEqual(result);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/chat");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ messages, values, today: "2026-12-29" });
  });

  it("surfaces the server's message for API errors", async () => {
    const err = sendChat(messages, values, "2026-12-29", json(503, { detail: "The AI assistant is not configured." }));
    await expect(err).rejects.toThrow(new ChatError("The AI assistant is not configured."));
  });

  it("uses a generic message for validation errors and non-JSON bodies", async () => {
    await expect(sendChat(messages, values, "x", json(422, { detail: [{ msg: "bad" }] }))).rejects.toThrow(/try again/);
    const html = vi.fn().mockResolvedValue(new Response("<html>", { status: 500 }));
    await expect(sendChat(messages, values, "x", html)).rejects.toThrow(/try again/);
  });

  it("reports network failures", async () => {
    const down = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(sendChat(messages, values, "x", down)).rejects.toThrow(/Could not reach the server/);
  });
});

describe("recentHistory", () => {
  const turns = (n: number): ChatMessage[] =>
    Array.from({ length: n }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: String(i) }) as ChatMessage);

  it("keeps short conversations intact", () => {
    expect(recentHistory(turns(5))).toEqual(turns(5));
  });

  it("keeps only recent messages and starts at a user message", () => {
    const long = [...turns(100), { role: "user" as const, content: "last" }];
    const recent = recentHistory(long);
    expect(recent.length).toBeLessThanOrEqual(MAX_HISTORY);
    expect(recent[0].role).toBe("user");
    expect(recent.at(-1)).toEqual({ role: "user", content: "last" });
  });

  it("is what sendChat posts", async () => {
    const fetchImpl = json(200, { reply: "ok", values });
    await sendChat([...turns(100), { role: "user", content: "last" }], values, "x", fetchImpl);
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body).messages.length).toBeLessThanOrEqual(MAX_HISTORY);
  });
});
