import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyValues, templateFiles } from "@/lib/documents";
import { ToastProvider } from "./ui/Toast";
import Workspace from "./Workspace";
import { json, location, resetNavigation, stubFetch } from "./test-utils";

vi.mock("next/navigation", async () => (await import("./test-utils")).navigation);

const templates = Object.fromEntries(templateFiles().map((f) => [f, readFileSync(`content/${f}`, "utf8")]));
const renderWorkspace = () => render(<ToastProvider><Workspace templates={templates} /></ToastProvider>);

beforeEach(resetNavigation);
afterEach(() => vi.unstubAllGlobals());

describe("Workspace", () => {
  it("starts a new document without a ?doc parameter", () => {
    const fetchMock = stubFetch({});
    renderWorkspace();
    expect(screen.getByText("Your document will appear here")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("loads and opens ?doc=ID", async () => {
    location.search = "?doc=5";
    stubFetch({
      "GET /api/documents/5": () =>
        json(200, {
          id: 5,
          title: "Pilot Agreement",
          documentType: "pilot",
          createdAt: "2026-12-30T10:00:00+00:00",
          updatedAt: "2026-12-30T10:00:00+00:00",
          values: { ...emptyValues(), documentType: "pilot", terms: {} },
          messages: [{ role: "assistant", content: "Welcome back to your pilot." }],
        }),
    });
    renderWorkspace();
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(await screen.findByText("Welcome back to your pilot.")).toBeInTheDocument();
    expect(screen.getByTestId("document-preview")).toBeInTheDocument();
  });

  it("explains when the document cannot be opened", async () => {
    location.search = "?doc=99";
    stubFetch({ "GET /api/documents/99": () => json(404, { detail: "Document not found." }) });
    renderWorkspace();
    expect(await screen.findByRole("alert")).toHaveTextContent("Document not found.");
    expect(screen.getByRole("link", { name: "My documents" })).toHaveAttribute("href", expect.stringMatching(/^\/documents\/?$/));
  });

  it("rejects ids that are not numbers without calling the server", () => {
    location.search = "?doc=abc";
    const fetchMock = stubFetch({});
    renderWorkspace();
    expect(screen.getByRole("alert")).toHaveTextContent("Document not found.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
