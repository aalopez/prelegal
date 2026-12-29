import { readFileSync } from "node:fs";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultValues, todayISO } from "@/lib/nda";
import NdaCreator from "./NdaCreator";

const cover = readFileSync("content/Mutual-NDA-coverpage.md", "utf8");
const terms = readFileSync("content/Mutual-NDA.md", "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("NdaCreator", () => {
  it("replaces the form with a chat and keeps the preview and downloads", () => {
    render(<NdaCreator coverTemplate={cover} termsTemplate={terms} />);
    expect(screen.getByRole("log")).toBeInTheDocument();
    expect(screen.queryByLabelText("Purpose")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download Markdown" })).toBeInTheDocument();
  });

  it("updates the preview from the AI's reply", async () => {
    const today = todayISO();
    const updated = { ...defaultValues(today), governingLaw: "Delaware", party1: { ...defaultValues().party1, company: "Acme Corp" } };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ reply: "Noted.", values: updated }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<NdaCreator coverTemplate={cover} termsTemplate={terms} />);

    await user.type(screen.getByLabelText("Message"), "Acme Corp, Delaware law{Enter}");
    await screen.findByText("Noted.");
    const preview = screen.getByTestId("nda-preview");
    expect(within(preview).getAllByText(/Acme Corp/).length).toBeGreaterThan(0);
    expect(within(preview).getAllByText(/Delaware/).length).toBeGreaterThan(0);
    // The effective date shown in the preview (today) is what the AI sees.
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).values.effectiveDate).toBe(today);
  });
});
