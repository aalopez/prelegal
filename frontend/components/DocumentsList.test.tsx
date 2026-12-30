import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import DocumentsList from "./DocumentsList";
import { ToastProvider } from "./ui/Toast";
import { json, stubFetch } from "./test-utils";

afterEach(() => vi.unstubAllGlobals());

const doc = (id: number, title: string, documentType = "pilot") => ({
  id,
  title,
  documentType,
  createdAt: "2026-12-30T10:00:00+00:00",
  updatedAt: "2026-12-30T11:00:00+00:00",
});

const renderList = () => render(<ToastProvider><DocumentsList /></ToastProvider>);

describe("DocumentsList", () => {
  it("lists saved documents with their type and links to open them", async () => {
    stubFetch({ "GET /api/documents": () => json(200, { documents: [doc(2, "Mutual NDA – Acme", "mutual-nda"), doc(1, "Pilot Agreement")] }) });
    renderList();
    const list = await screen.findByRole("list", { name: "Saved documents" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Mutual NDA – Acme");
    expect(items[0]).toHaveTextContent("Mutual Non-Disclosure Agreement");
    expect(within(items[0]).getByRole("link", { name: "Open" })).toHaveAttribute("href", "/?doc=2");
    expect(within(items[1]).getByRole("link", { name: "Pilot Agreement" })).toHaveAttribute("href", "/?doc=1");
  });

  it("shows an empty state", async () => {
    stubFetch({ "GET /api/documents": () => json(200, { documents: [] }) });
    renderList();
    expect(await screen.findByText("No documents yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Draft your first document" })).toHaveAttribute("href", "/");
  });

  it("shows load errors", async () => {
    stubFetch({ "GET /api/documents": () => json(500) });
    renderList();
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  });

  it("deletes a document after confirmation", async () => {
    const fetchMock = stubFetch({
      "GET /api/documents": () => json(200, { documents: [doc(1, "Pilot Agreement")] }),
      "DELETE /api/documents/1": () => json(204),
    });
    const user = userEvent.setup();
    renderList();
    await user.click(await screen.findByRole("button", { name: "Delete Pilot Agreement" }));
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(); // keyboard users land on the safe choice
    // Cancelling keeps it and returns focus to the trash button.
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole("button", { name: "Delete Pilot Agreement" })).toHaveFocus());

    await user.click(screen.getByRole("button", { name: "Delete Pilot Agreement" }));
    await user.click(within(screen.getByRole("group", { name: "Delete Pilot Agreement?" })).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("No documents yet")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Document deleted.");
    expect(screen.getByRole("heading", { name: "My documents" })).toHaveFocus();
  });

  it("keeps the document and says so when deleting fails", async () => {
    stubFetch({
      "GET /api/documents": () => json(200, { documents: [doc(1, "Pilot Agreement")] }),
      "DELETE /api/documents/1": () => json(404, { detail: "Document not found." }),
    });
    const user = userEvent.setup();
    renderList();
    await user.click(await screen.findByRole("button", { name: "Delete Pilot Agreement" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Document not found.");
    expect(screen.getByRole("link", { name: "Pilot Agreement" })).toBeInTheDocument();
  });
});
