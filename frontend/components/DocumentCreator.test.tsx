import { readFileSync } from "node:fs";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyValues, templateFiles, todayISO, type DocValues } from "@/lib/documents";
import DocumentCreator from "./DocumentCreator";

const templates = Object.fromEntries(templateFiles().map((f) => [f, readFileSync(`content/${f}`, "utf8")]));

afterEach(() => vi.unstubAllGlobals());

function replyWith(...values: DocValues[]) {
  const fetchMock = vi.fn();
  for (const v of values) {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ reply: `Now ${v.documentType}.`, values: v }), { status: 200 }));
  }
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("DocumentCreator", () => {
  it("lists the supported documents until one is chosen, with downloads disabled", () => {
    render(<DocumentCreator templates={templates} />);
    expect(screen.getByRole("log")).toBeInTheDocument();
    expect(screen.queryByTestId("document-preview")).not.toBeInTheDocument();
    expect(screen.getByText("Your document will appear here")).toBeInTheDocument();
    expect(screen.getByText("Cloud Service Agreement")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Download Markdown" })).toBeDisabled();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("shows the document the AI chose and updates it from later turns", async () => {
    const today = todayISO();
    const base = { ...emptyValues(), effectiveDate: today };
    const csa: DocValues = { ...base, documentType: "csa", party1: { ...base.party1, company: "Acme Corp" }, terms: { subscriptionPeriod: "1 year" } };
    const nda: DocValues = { ...csa, documentType: "mutual-nda", governingLaw: "Delaware", terms: {} };
    const fetchMock = replyWith(csa, nda);
    const user = userEvent.setup();
    render(<DocumentCreator templates={templates} />);

    await user.type(screen.getByLabelText("Message"), "A SaaS contract for Acme Corp{Enter}");
    await screen.findByText("Now csa.");
    let preview = screen.getByTestId("document-preview");
    expect(within(screen.getByRole("complementary")).getByRole("heading", { name: "Cloud Service Agreement" })).toBeInTheDocument();
    expect(within(preview).getAllByText(/Acme Corp/).length).toBeGreaterThan(0);
    expect(preview).toHaveTextContent("Subscription Period: 1 year");
    expect(screen.getByRole("button", { name: "Download Markdown" })).toBeEnabled();
    expect(screen.getByRole("note")).toHaveTextContent("not legal advice");
    expect(preview).not.toHaveTextContent("not legal advice"); // shown in the app, not in the document
    // The effective date shown in the preview (today) is what the AI sees.
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).values.effectiveDate).toBe(today);

    await user.type(screen.getByLabelText("Message"), "Actually, an NDA{Enter}");
    await screen.findByText("Now mutual-nda.");
    preview = screen.getByTestId("document-preview");
    expect(within(preview).getAllByText(/Delaware/).length).toBeGreaterThan(0);
    expect(within(preview).getAllByText(/Mutual Non-Disclosure Agreement/).length).toBeGreaterThan(0);
  });

  it("downloads the Markdown under the document's file name", async () => {
    replyWith({ ...emptyValues(), documentType: "pilot", terms: {} });
    const createObjectURL = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("Pilot-Agreement.md");
    });
    const user = userEvent.setup();
    render(<DocumentCreator templates={templates} />);
    await user.type(screen.getByLabelText("Message"), "A pilot{Enter}");
    await screen.findByText("Now pilot.");
    await user.click(screen.getByRole("button", { name: "Download Markdown" }));
    expect(click).toHaveBeenCalledOnce();
    click.mockRestore();
  });
});
