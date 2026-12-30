import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChatError } from "@/lib/chat";
import { emptyValues } from "@/lib/documents";
import ChatPanel, { GREETING } from "./ChatPanel";

const values = { ...emptyValues(), effectiveDate: "2026-12-29" };

function setup(send = vi.fn()) {
  const onValues = vi.fn();
  render(<ChatPanel values={values} today="2026-12-29" onValues={onValues} send={send} />);
  return { user: userEvent.setup(), send, onValues, box: screen.getByLabelText("Message") };
}

describe("ChatPanel", () => {
  it("starts with the greeting and no request", () => {
    const { send } = setup();
    expect(screen.getByRole("log")).toHaveTextContent(GREETING);
    expect(send).not.toHaveBeenCalled();
  });

  it("sends the history (without the greeting) and applies the reply", async () => {
    const next = { ...values, party1: { ...values.party1, company: "Acme" } };
    const send = vi.fn().mockResolvedValueOnce({ reply: "Who signs for Acme?", values: next })
      .mockResolvedValueOnce({ reply: "Thanks!", values: next });
    const { user, onValues, box } = setup(send);

    await user.type(box, "Acme and Globex{Enter}");
    expect(await screen.findByText("Who signs for Acme?")).toBeInTheDocument();
    expect(send).toHaveBeenCalledWith([{ role: "user", content: "Acme and Globex" }], values, "2026-12-29");
    expect(onValues).toHaveBeenCalledWith(next);
    expect(box).toHaveValue("");

    await user.type(box, "Ada{Enter}");
    await screen.findByText("Thanks!");
    expect(send.mock.calls[1][0]).toEqual([
      { role: "user", content: "Acme and Globex" },
      { role: "assistant", content: "Who signs for Acme?" },
      { role: "user", content: "Ada" },
    ]);
  });

  it("Shift+Enter adds a newline instead of sending; blank input is ignored", async () => {
    const { user, send, box } = setup();
    await user.type(box, "line one{Shift>}{Enter}{/Shift}");
    expect(send).not.toHaveBeenCalled();
    expect(box).toHaveValue("line one\n");
    await user.clear(box);
    await user.type(box, "   {Enter}");
    expect(send).not.toHaveBeenCalled();
  });

  it("shows a thinking indicator and blocks sending while waiting", async () => {
    let resolve!: (r: unknown) => void;
    const send = vi.fn(() => new Promise((r) => (resolve = r)));
    const { user, box } = setup(send);
    await user.type(box, "hello{Enter}");
    expect(screen.getByText("Thinking…")).toBeInTheDocument();
    await user.type(box, "again{Enter}");
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    resolve({ reply: "Hi", values });
    await waitFor(() => expect(screen.queryByText("Thinking…")).not.toBeInTheDocument());
  });

  it("shows errors and retries the same history without duplicating the message", async () => {
    const send = vi.fn().mockRejectedValueOnce(new ChatError("The AI assistant is not configured."))
      .mockResolvedValueOnce({ reply: "Back online.", values });
    const { user, box, onValues } = setup(send);
    await user.type(box, "hello{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("The AI assistant is not configured.");
    expect(onValues).not.toHaveBeenCalled();
    expect(screen.getAllByText("hello")).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Back online.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(send.mock.calls[1][0]).toEqual([{ role: "user", content: "hello" }]);
    expect(screen.getAllByText("hello")).toHaveLength(1);
  });
});
