import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "./Toast";

afterEach(() => vi.useRealTimers());

function Trigger({ message, tone }: { message: string; tone?: "success" | "error" }) {
  const toast = useToast();
  return <button onClick={() => toast(message, tone)}>show</button>;
}

describe("Toast", () => {
  it("dismisses success toasts on its own but keeps errors until dismissed", () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Trigger message="Saved." />
        <Trigger message="Failed." tone="error" />
      </ToastProvider>,
    );
    const [ok, fail] = screen.getAllByRole("button", { name: "show" });
    act(() => ok.click());
    act(() => fail.click());
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
    expect(screen.getByRole("alert")).toHaveTextContent("Failed.");

    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();

    act(() => screen.getByRole("button", { name: "Dismiss" }).click());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("must be used inside the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Trigger message="x" />)).toThrow(/ToastProvider/);
  });
});
