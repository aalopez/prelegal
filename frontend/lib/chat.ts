import type { DocValues } from "@/lib/documents";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatResult {
  reply: string;
  /** The full document values after the AI's turn (merged and validated server-side). */
  values: DocValues;
}

/** Error with a message that is safe to show to the user. */
export class ChatError extends Error {}

export type SendChat = (messages: ChatMessage[], values: DocValues, today: string) => Promise<ChatResult>;

// Keep in sync with backend/app/api/chat.py.
export const MAX_MESSAGE_LENGTH = 4000;
/** Recent messages sent per turn; the field values carry everything decided earlier. */
export const MAX_HISTORY = 40;

export const GENERIC_ERROR = "Something went wrong talking to the AI assistant. Please try again.";

/** The last MAX_HISTORY messages, starting at a user message. */
export function recentHistory(messages: ChatMessage[]): ChatMessage[] {
  const recent = messages.slice(-MAX_HISTORY);
  const firstUser = recent.findIndex((m) => m.role === "user");
  return firstUser === -1 ? [] : recent.slice(firstUser);
}

/** One stateless chat turn against the backend (same origin as the static export). */
export async function sendChat(
  messages: ChatMessage[],
  values: DocValues,
  today: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ChatResult> {
  let res: Response;
  try {
    res = await fetchImpl("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: recentHistory(messages), values, today }),
    });
  } catch {
    throw new ChatError("Could not reach the server. Check your connection and try again.");
  }
  if (!res.ok) {
    const detail = await res.json().then((b) => b?.detail, () => undefined);
    // FastAPI validation errors carry a list in `detail`; only plain strings are user-facing.
    throw new ChatError(typeof detail === "string" ? detail : GENERIC_ERROR);
  }
  return res.json();
}
