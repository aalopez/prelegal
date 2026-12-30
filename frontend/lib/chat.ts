import { apiFetch } from "@/lib/api";
import type { DocValues } from "@/lib/documents";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  values: DocValues;
  today: string;
  /** The saved document this chat continues; null until the first save. */
  documentId: number | null;
}

export interface ChatResult {
  reply: string;
  /** The full document values after the AI's turn (merged and validated server-side). */
  values: DocValues;
  /** Set once a document has been chosen: the server saves every turn to it. */
  documentId: number | null;
}

export type SendChat = (request: ChatRequest) => Promise<ChatResult>;

// Keep in sync with backend/app/api/chat.py.
export const MAX_MESSAGE_LENGTH = 4000;
/** Recent messages sent per turn; the field values carry everything decided earlier. */
export const MAX_HISTORY = 40;

export const CHAT_ERROR = "Something went wrong talking to the AI assistant. Please try again.";

/** The last MAX_HISTORY messages, starting at a user message. */
export function recentHistory(messages: ChatMessage[]): ChatMessage[] {
  const recent = messages.slice(-MAX_HISTORY);
  const firstUser = recent.findIndex((m) => m.role === "user");
  return firstUser === -1 ? [] : recent.slice(firstUser);
}

/** One chat turn against the backend, which also saves the document. */
export const sendChat: SendChat = ({ messages, values, today, documentId }) =>
  apiFetch<ChatResult>("/api/chat", {
    method: "POST",
    body: { messages: recentHistory(messages), values, today, ...(documentId === null ? {} : { documentId }) },
    fallback: CHAT_ERROR,
  });
