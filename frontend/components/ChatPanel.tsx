"use client";

import { ArrowUp, Sparkles } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import ChatMarkdown from "@/components/ChatMarkdown";
import Alert from "@/components/ui/Alert";
import { fieldClass } from "@/components/ui/Input";
import { errorMessage } from "@/lib/api";
import { CHAT_ERROR, MAX_MESSAGE_LENGTH, sendChat, type ChatMessage, type ChatResult, type SendChat } from "@/lib/chat";
import { cn, FOCUS_RING } from "@/lib/cn";
import { DOCUMENTS, type DocValues } from "@/lib/documents";

/** Markdown, like the assistant's replies. */
export const GREETING = [
  "Hi! I'll help you draft a legal agreement. I can prepare:",
  DOCUMENTS.map((d) => `- **${d.name}**`).join("\n"),
  "What do you need? Tell me a little about the deal and who the parties are, and I'll suggest the right document if you're not sure.",
].join("\n\n");

export const STARTERS = [
  "We need an NDA before sharing confidential information",
  "We're selling our SaaS product to a customer",
  "Help me choose the right agreement",
];

/** Lets the page send a message on the user's behalf (e.g. from a document card). */
export interface ChatHandle {
  send(text: string): void;
}

/**
 * The conversation. The parent owns the messages (so a saved document can be
 * reopened with its chat); this component owns typing, sending and errors.
 */
export default function ChatPanel({
  ref,
  messages,
  onMessages,
  values,
  today,
  documentId,
  onResult,
  send = sendChat,
}: {
  ref?: React.Ref<ChatHandle>;
  messages: ChatMessage[];
  onMessages: (messages: ChatMessage[]) => void;
  values: DocValues;
  today: string;
  documentId: number | null;
  onResult: (result: ChatResult) => void;
  send?: SendChat;
}) {
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo?.({ top: logRef.current.scrollHeight });
  }, [messages, pending, error]);

  const run = async (history: ChatMessage[]) => {
    setPending(true);
    setError(null);
    try {
      const result = await send({ messages: history, values, today, documentId });
      onMessages([...history, { role: "assistant", content: result.reply }]);
      onResult(result);
    } catch (err) {
      setError(errorMessage(err, CHAT_ERROR));
    } finally {
      setPending(false);
    }
  };

  // While an error is shown, Retry is the way forward: it keeps one reply per message.
  const blocked = pending || !!error;

  const submit = (raw: string) => {
    const text = raw.trim();
    if (!text || blocked) return;
    const history: ChatMessage[] = [...messages, { role: "user", content: text }];
    onMessages(history);
    setInput("");
    void run(history);
  };

  useImperativeHandle(ref, () => ({ send: submit }));

  // The greeting is shown but never sent: the backend prompt already knows about it.
  const shown: ChatMessage[] = [{ role: "assistant", content: GREETING }, ...messages];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={logRef} role="log" aria-live="polite" aria-label="Conversation" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
        {shown.map((m, i) => (
          <Bubble key={i} message={m} />
        ))}
        {messages.length === 0 && !pending && (
          <div className="flex flex-wrap gap-2 pl-10">
            {STARTERS.map((s) => (
              <button
                key={s}
                onClick={() => submit(s)}
                className={cn(
                  "rounded-full border border-primary/30 bg-white px-3 py-1.5 text-left text-xs font-medium text-primary transition-colors hover:border-primary hover:bg-primary/5",
                  FOCUS_RING,
                )}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {pending && <TypingIndicator />}
        {error && (
          <Alert tone="error" className="ml-10">
            <div className="flex items-center justify-between gap-3">
              <span>{error}</span>
              {/* history already ends with the unanswered user message */}
              <button onClick={() => void run(messages)} className={cn("shrink-0 rounded font-semibold underline", FOCUS_RING)}>
                Retry
              </button>
            </div>
          </Alert>
        )}
      </div>

      <form
        className="border-t border-zinc-200 bg-white p-3 sm:p-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
        }}
      >
        <div className="relative">
          <textarea
            aria-label="Message"
            rows={2}
            value={input}
            placeholder="Describe your deal or answer the question…"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit(input);
              }
            }}
            maxLength={MAX_MESSAGE_LENGTH}
            className={cn(fieldClass, "block resize-none py-2.5 pr-12")}
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={blocked || !input.trim()}
            className={cn(
              "absolute right-2 bottom-2 flex size-8 items-center justify-center rounded-lg bg-secondary text-white shadow-sm transition-colors hover:bg-secondary/90 disabled:opacity-40",
              FOCUS_RING,
            )}
          >
            <ArrowUp aria-hidden className="size-4" />
          </button>
        </div>
        <p className="mt-1.5 text-xs text-zinc-500">Enter to send · Shift+Enter for a new line</p>
      </form>
    </div>
  );
}

function Avatar() {
  return (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-navy text-accent">
      <Sparkles className="size-3.5" />
    </span>
  );
}

function Bubble({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-white shadow-sm">
          {message.content}
        </p>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3">
      <Avatar />
      <div className="max-w-[85%] min-w-0 rounded-2xl rounded-tl-md border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-800 shadow-sm">
        <ChatMarkdown>{message.content}</ChatMarkdown>
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-3">
      <Avatar />
      <div role="status" aria-label="Assistant is typing" className="flex gap-1 rounded-2xl rounded-tl-md border border-zinc-200 bg-white px-4 py-3 shadow-sm">
        {[0, 1, 2].map((i) => (
          <span key={i} className="typing-dot size-1.5 rounded-full bg-zinc-400" />
        ))}
      </div>
    </div>
  );
}
