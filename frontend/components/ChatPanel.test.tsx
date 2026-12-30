import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import type { ChatMessage, ChatResult, SendChat } from "@/lib/chat";
import { DOCUMENTS, emptyValues } from "@/lib/documents";
import ChatPanel, { GREETING, STARTERS, type ChatHandle } from "./ChatPanel";

const values = { ...emptyValues(), effectiveDate: "2026-12-29" };

/** ChatPanel with its messages held by a parent, as in the app. */
function Harness({ send, onResult, initial = [], documentId = null }: {
  send: ReturnType<typeof vi.fn>;
  onResult: (r: ChatResult) => void;
  initial?: ChatMessage[];
  documentId?: number | null;
}) {
  const [messages, setMessages] = useState(initial);
  const ref = useRef<ChatHandle>(null);
  return (
    <>
      <button onClick={() => ref.current?.send("From a card")}>external send</button>
      <ChatPanel ref={ref} messages={messages} onMessages={setMessages} values={values} today="2026-12-29" documentId={documentId} onResult={onResult} send={send as unknown as SendChat} />
    </>
  );
}

function setup(send = vi.fn(), props: { initial?: ChatMessage[]; documentId?: number | null } = {}) {
  const onResult = vi.fn();
  render(<Harness send={send} onResult={onResult} {...props} />);
  return { user: userEvent.setup(), send, onResult, box: screen.getByLabelText("Message") };
}

const result = (reply: string, documentId: number | null = null) => ({ reply, values, documentId });

describe("ChatPanel", () => {
  it("starts with the greeting and starter prompts, and no request", () => {
    const { send } = setup();
    const log = screen.getByRole("log");
    expect(log).toHaveTextContent("I'll help you draft a legal agreement");
    // The supported documents are a bulleted list, not a run-on sentence.
    const items = within(log).getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toEqual(DOCUMENTS.map((d) => d.name));
    expect(GREETING).toContain("- **Mutual Non-Disclosure Agreement**");
    for (const s of STARTERS) expect(screen.getByRole("button", { name: s })).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it("sends the history (without the greeting) and reports the result", async () => {
    const send = vi.fn().mockResolvedValueOnce(result("Who signs for Acme?", 4)).mockResolvedValueOnce(result("Thanks!", 4));
    const { user, onResult, box } = setup(send);

    await user.type(box, "Acme and Globex{Enter}");
    expect(await screen.findByText("Who signs for Acme?")).toBeInTheDocument();
    expect(send).toHaveBeenCalledWith({ messages: [{ role: "user", content: "Acme and Globex" }], values, today: "2026-12-29", documentId: null });
    expect(onResult).toHaveBeenCalledWith(result("Who signs for Acme?", 4));
    expect(box).toHaveValue("");
    expect(screen.queryByRole("button", { name: STARTERS[0] })).not.toBeInTheDocument();

    await user.type(box, "Ada{Enter}");
    await screen.findByText("Thanks!");
    expect(send.mock.calls[1][0].messages).toEqual([
      { role: "user", content: "Acme and Globex" },
      { role: "assistant", content: "Who signs for Acme?" },
      { role: "user", content: "Ada" },
    ]);
  });

  it("continues a reopened conversation with its document id", async () => {
    const initial: ChatMessage[] = [
      { role: "user", content: "A pilot please" },
      { role: "assistant", content: "Sure, who is the customer?" },
    ];
    const send = vi.fn().mockResolvedValueOnce(result("Got it.", 9));
    const { user, box } = setup(send, { initial, documentId: 9 });
    expect(screen.getByText("Sure, who is the customer?")).toBeInTheDocument();
    await user.type(box, "Globex{Enter}");
    await screen.findByText("Got it.");
    expect(send.mock.calls[0][0]).toMatchObject({ documentId: 9, messages: [...initial, { role: "user", content: "Globex" }] });
  });

  it("sends a starter prompt, or a message from the page, on click", async () => {
    const send = vi.fn().mockResolvedValueOnce(result("Happy to help.")).mockResolvedValueOnce(result("OK."));
    const { user } = setup(send);
    await user.click(screen.getByRole("button", { name: STARTERS[2] }));
    await screen.findByText("Happy to help.");
    expect(send.mock.calls[0][0].messages).toEqual([{ role: "user", content: STARTERS[2] }]);

    await user.click(screen.getByRole("button", { name: "external send" }));
    await screen.findByText("OK.");
    expect(send.mock.calls[1][0].messages.at(-1)).toEqual({ role: "user", content: "From a card" });
  });

  it("renders the assistant's Markdown but keeps the user's text as typed", async () => {
    const reply = "Thanks! A few questions:\n\n1. Who signs for **Acme**?\n2. Which state's law applies?\n\nSee [Common Paper](https://commonpaper.com).";
    const send = vi.fn().mockResolvedValueOnce(result(reply));
    const { user, box } = setup(send);
    await user.type(box, "We are **Acme**{Enter}");
    await screen.findByText("Which state's law applies?");

    const log = screen.getByRole("log");
    expect(within(log).getByText("Acme", { selector: "strong" })).toBeInTheDocument();
    expect(log.querySelector("ol")?.children).toHaveLength(2); // the numbered questions
    const link = within(log).getByRole("link", { name: "Common Paper" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
    expect(within(log).getByText("We are **Acme**")).toBeInTheDocument(); // user text is not parsed
  });

  it("never renders raw HTML from the assistant", async () => {
    const send = vi.fn().mockResolvedValueOnce(result('Careful <img src=x onerror="alert(1)"> <b>there</b>'));
    const { user, box } = setup(send);
    await user.type(box, "hello{Enter}");
    await screen.findByText(/Careful/);
    const log = screen.getByRole("log");
    expect(log.querySelector("img")).toBeNull();
    expect(log.querySelector("b")).toBeNull();
  });

  it("Shift+Enter adds a newline instead of sending; blank input is ignored", async () => {
    const { user, send, box } = setup();
    await user.type(box, "line one{Shift>}{Enter}{/Shift}");
    expect(send).not.toHaveBeenCalled();
    expect(box).toHaveValue("line one\n");
    await user.clear(box);
    await user.type(box, "   {Enter}");
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("shows a typing indicator and blocks sending while waiting", async () => {
    let resolve!: (r: unknown) => void;
    const send = vi.fn(() => new Promise((r) => (resolve = r)));
    const { user, box } = setup(send);
    await user.type(box, "hello{Enter}");
    expect(screen.getByRole("status", { name: "Assistant is typing" })).toBeInTheDocument();
    await user.type(box, "again{Enter}");
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    resolve(result("Hi"));
    await waitFor(() => expect(screen.queryByRole("status", { name: "Assistant is typing" })).not.toBeInTheDocument());
  });

  it("shows errors and retries the same history without duplicating the message", async () => {
    const send = vi.fn().mockRejectedValueOnce(new ApiError("The AI assistant is not configured.", 503))
      .mockResolvedValueOnce(result("Back online."));
    const { user, box, onResult } = setup(send);
    await user.type(box, "hello{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("The AI assistant is not configured.");
    expect(onResult).not.toHaveBeenCalled();
    expect(screen.getAllByText("hello")).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Back online.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(send.mock.calls[1][0].messages).toEqual([{ role: "user", content: "hello" }]);
    expect(screen.getAllByText("hello")).toHaveLength(1);
  });

  it("uses a generic message for unexpected failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { user, box } = setup(vi.fn().mockRejectedValueOnce(new TypeError("boom")));
    await user.type(box, "hello{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(/talking to the AI assistant/);
  });
});
