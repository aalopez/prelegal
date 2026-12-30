"use client";

import { useEffect, useRef, useState } from "react";
import { ChatError, GENERIC_ERROR, MAX_MESSAGE_LENGTH, sendChat, type ChatMessage, type SendChat } from "@/lib/chat";
import { DOCUMENTS, type DocValues } from "@/lib/documents";

export const GREETING =
  "Hi! I'll help you draft a legal agreement. I can prepare a " +
  DOCUMENTS.map((d) => d.name).join(", ").replace(/, ([^,]*)$/, " or $1") +
  ". What do you need? Tell me a little about the deal and who the parties are, " +
  "and I'll suggest the right document if you're not sure.";

export default function ChatPanel({
  values,
  today,
  onValues,
  send = sendChat,
}: {
  values: DocValues;
  today: string;
  onValues: (values: DocValues) => void;
  send?: SendChat;
}) {
  // The greeting is shown but never sent: the backend prompt already knows about it.
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo?.({ top: logRef.current.scrollHeight });
  }, [history, pending, error]);

  const run = async (messages: ChatMessage[]) => {
    setPending(true);
    setError(null);
    try {
      const result = await send(messages, values, today);
      setHistory([...messages, { role: "assistant", content: result.reply }]);
      onValues(result.values);
    } catch (err) {
      const known = err instanceof ChatError;
      if (!known) console.error("Chat request failed", err);
      setError(known ? err.message : GENERIC_ERROR);
    } finally {
      setPending(false);
    }
  };

  const submit = () => {
    const text = input.trim();
    if (!text || pending) return;
    const messages: ChatMessage[] = [...history, { role: "user", content: text }];
    setHistory(messages);
    setInput("");
    void run(messages);
  };

  const shown: ChatMessage[] = [{ role: "assistant", content: GREETING }, ...history];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={logRef} role="log" aria-live="polite" aria-label="Conversation" className="min-h-0 flex-1 space-y-3 overflow-y-auto py-3">
        {shown.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <p
              className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${
                m.role === "user" ? "bg-primary text-white" : "bg-zinc-100 text-zinc-900"
              }`}
            >
              {m.content}
            </p>
          </div>
        ))}
        {pending && <p className="text-sm italic text-muted">Thinking…</p>}
        {error && (
          <div role="alert" className="flex items-center justify-between gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            <span>{error}</span>
            {/* history already ends with the unanswered user message */}
            <button onClick={() => void run(history)} className="shrink-0 font-medium underline">
              Retry
            </button>
          </div>
        )}
      </div>

      <form
        className="flex gap-2 border-t border-zinc-200 pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <textarea
          aria-label="Message"
          rows={2}
          value={input}
          placeholder="Type your answer…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          maxLength={MAX_MESSAGE_LENGTH}
          className="flex-1 resize-none rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 focus:border-primary focus:outline-none"
        />
        {/* While an error is shown, Retry is the way forward: it keeps one reply per message. */}
        <button
          type="submit"
          disabled={pending || !input.trim() || !!error}
          className="self-end rounded bg-secondary px-3 py-1.5 text-sm font-medium text-white hover:bg-secondary/90 disabled:opacity-60"
        >
          Send
        </button>
      </form>
    </div>
  );
}
