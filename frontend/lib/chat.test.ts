import { afterEach, describe, expect, it, vi } from "vitest";
import { bodyOf, json, stubFetch } from "@/components/test-utils";
import { ApiError } from "./api";
import { MAX_HISTORY, recentHistory, sendChat, type ChatMessage } from "./chat";
import { emptyValues } from "./documents";

const values = { ...emptyValues(), effectiveDate: "2026-12-29" };
const messages = [{ role: "user" as const, content: "Acme and Globex" }];
const request = { messages, values, today: "2026-12-29", documentId: null };

afterEach(() => vi.unstubAllGlobals());

describe("sendChat", () => {
  it("posts the history, values and date and returns the result", async () => {
    const result = { reply: "Who signs?", values: { ...values, governingLaw: "Delaware" }, documentId: null };
    const fetchMock = stubFetch({ "POST /api/chat": () => json(200, result) });
    await expect(sendChat(request)).resolves.toEqual(result);
    expect(bodyOf(fetchMock)).toEqual({ messages, values, today: "2026-12-29" });
  });

  it("continues a saved document by sending its id", async () => {
    const fetchMock = stubFetch({ "POST /api/chat": () => json(200, { reply: "ok", values, documentId: 7 }) });
    await sendChat({ ...request, documentId: 7 });
    expect(bodyOf(fetchMock).documentId).toBe(7);
  });

  it("surfaces the server's message for API errors and a chat-specific one otherwise", async () => {
    stubFetch({
      "POST /api/chat": [() => json(503, { detail: "The AI assistant is not configured." }), () => json(422, { detail: [] })],
    });
    await expect(sendChat(request)).rejects.toEqual(new ApiError("The AI assistant is not configured.", 503));
    await expect(sendChat(request)).rejects.toThrow(/talking to the AI assistant/);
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
    const fetchMock = stubFetch({ "POST /api/chat": () => json(200, { reply: "ok", values, documentId: null }) });
    await sendChat({ ...request, messages: [...turns(100), { role: "user", content: "last" }] });
    expect(bodyOf(fetchMock).messages.length).toBeLessThanOrEqual(MAX_HISTORY);
  });
});
