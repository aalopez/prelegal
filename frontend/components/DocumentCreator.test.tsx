import { readFileSync } from "node:fs";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DRAFT_NOTICE } from "@/lib/disclaimer";
import { emptyValues, templateFiles, todayISO, type DocValues } from "@/lib/documents";
import type { SavedDocument } from "@/lib/savedDocuments";
import DocumentCreator from "./DocumentCreator";
import { ToastProvider } from "./ui/Toast";
import { bodyOf, json, stubFetch } from "./test-utils";

const templates = Object.fromEntries(templateFiles().map((f) => [f, readFileSync(`content/${f}`, "utf8")]));

afterEach(() => vi.unstubAllGlobals());

/** Chat turns that answer "Now <type>." and save as document 7. */
function replyWith(...values: DocValues[]) {
  return stubFetch({
    "POST /api/chat": values.map((v) => () => json(200, { reply: `Now ${v.documentType}.`, values: v, documentId: v.documentType ? 7 : null })),
  });
}

const renderCreator = (initial?: SavedDocument) =>
  render(<ToastProvider><DocumentCreator templates={templates} initial={initial} /></ToastProvider>);

const base = () => ({ ...emptyValues(), effectiveDate: todayISO() });

describe("DocumentCreator", () => {
  it("offers the supported documents until one is chosen", () => {
    renderCreator();
    expect(screen.getByRole("log")).toBeInTheDocument();
    expect(screen.queryByTestId("document-preview")).not.toBeInTheDocument();
    expect(screen.getByText("Your document will appear here")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cloud Service Agreement/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Download/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("shows the document the AI chose, saves it, and updates it from later turns", async () => {
    const today = todayISO();
    const csa: DocValues = { ...base(), documentType: "csa", party1: { ...base().party1, company: "Acme Corp" }, terms: { subscriptionPeriod: "1 year" } };
    const nda: DocValues = { ...csa, documentType: "mutual-nda", governingLaw: "Delaware", terms: {} };
    const fetchMock = replyWith(csa, nda);
    const user = userEvent.setup();
    renderCreator();

    await user.type(screen.getByLabelText("Message"), "A SaaS contract for Acme Corp{Enter}");
    await screen.findByText("Now csa.");
    let preview = screen.getByTestId("document-preview");
    expect(within(screen.getByRole("complementary")).getByRole("heading", { name: "Cloud Service Agreement" })).toBeInTheDocument();
    expect(within(preview).getAllByText(/Acme Corp/).length).toBeGreaterThan(0);
    expect(preview).toHaveTextContent("Subscription Period: 1 year");
    expect(screen.getByRole("button", { name: "Download Markdown" })).toBeEnabled();
    expect(screen.getByText("Saved to My documents")).toBeInTheDocument();
    // The draft disclaimer is shown in the app, not inside the contract text.
    expect(screen.getByRole("note")).toHaveTextContent("not legal advice");
    expect(preview).not.toHaveTextContent("not legal advice");
    // The effective date shown in the preview (today) is what the AI sees; no document yet.
    expect(bodyOf(fetchMock, 0).values.effectiveDate).toBe(today);
    expect(bodyOf(fetchMock, 0)).not.toHaveProperty("documentId");

    await user.type(screen.getByLabelText("Message"), "Actually, an NDA{Enter}");
    await screen.findByText("Now mutual-nda.");
    expect(bodyOf(fetchMock, 1).documentId).toBe(7); // later turns update the saved document
    preview = screen.getByTestId("document-preview");
    expect(within(preview).getAllByText(/Delaware/).length).toBeGreaterThan(0);
    expect(within(preview).getAllByText(/Mutual Non-Disclosure Agreement/).length).toBeGreaterThan(0);
  });

  it("asks the assistant for a document picked from the list", async () => {
    const fetchMock = replyWith({ ...base(), documentType: "pilot", terms: {} });
    renderCreator();
    await userEvent.click(screen.getByRole("button", { name: /Pilot Agreement/ }));
    await screen.findByText("Now pilot.");
    expect(bodyOf(fetchMock).messages).toEqual([{ role: "user", content: "I'd like to create a Pilot Agreement." }]);
  });

  it("reopens a saved document with its chat", async () => {
    const values: DocValues = { ...base(), documentType: "pilot", party1: { ...base().party1, company: "Initech" }, terms: {} };
    const saved: SavedDocument = {
      id: 12,
      title: "Pilot Agreement – Initech",
      documentType: "pilot",
      createdAt: "2026-12-30T10:00:00+00:00",
      updatedAt: "2026-12-30T10:05:00+00:00",
      values,
      messages: [
        { role: "user", content: "A pilot with Initech" },
        { role: "assistant", content: "Sure. How long is the pilot?" },
      ],
    };
    const fetchMock = replyWith(values);
    renderCreator(saved);
    expect(screen.getByText("Sure. How long is the pilot?")).toBeInTheDocument();
    expect(within(screen.getByTestId("document-preview")).getAllByText(/Initech/).length).toBeGreaterThan(0);
    expect(screen.getByText("Saved to My documents")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText("Message"), "90 days{Enter}");
    await screen.findByText("Now pilot.");
    expect(bodyOf(fetchMock)).toMatchObject({ documentId: 12, messages: [...saved.messages, { role: "user", content: "90 days" }] });
  });

  it("downloads the Markdown under the document's file name, with the draft notice on top", async () => {
    replyWith({ ...base(), documentType: "pilot", terms: {} });
    let blob: Blob | undefined;
    const createObjectURL = vi.fn((b: Blob) => ((blob = b), "blob:x"));
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("Pilot-Agreement.md");
    });
    const user = userEvent.setup();
    renderCreator();
    await user.type(screen.getByLabelText("Message"), "A pilot{Enter}");
    await screen.findByText("Now pilot.");
    await user.click(screen.getByRole("button", { name: "Download Markdown" }));
    expect(click).toHaveBeenCalledOnce();
    expect(await blob!.text()).toMatch(new RegExp(`^> \\*\\*${DRAFT_NOTICE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\*\\*\n\n# `));
    click.mockRestore();
  });

  it("switches between chat and document on small screens", async () => {
    renderCreator();
    const chatTab = screen.getByRole("button", { name: "Chat" });
    const docTab = screen.getByRole("button", { name: "Document" });
    expect(chatTab).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(docTab);
    expect(docTab).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("region", { name: "Document preview" })).not.toHaveClass("hidden");
    expect(screen.getByRole("complementary")).toHaveClass("hidden");
  });
});
