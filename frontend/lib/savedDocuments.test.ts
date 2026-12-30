import { afterEach, describe, expect, it, vi } from "vitest";
import { json, stubFetch } from "@/components/test-utils";
import { deleteSavedDocument, getSavedDocument, listSavedDocuments } from "./savedDocuments";

afterEach(() => vi.unstubAllGlobals());

const summary = { id: 3, title: "Pilot Agreement – Acme", documentType: "pilot", createdAt: "2026-12-30T10:00:00+00:00", updatedAt: "2026-12-30T11:00:00+00:00" };

describe("saved documents", () => {
  it("lists, gets and deletes the user's documents", async () => {
    const fetchMock = stubFetch({
      "GET /api/documents": () => json(200, { documents: [summary] }),
      "GET /api/documents/3": () => json(200, { ...summary, values: {}, messages: [] }),
      "DELETE /api/documents/3": () => json(204),
    });
    await expect(listSavedDocuments()).resolves.toEqual([summary]);
    await expect(getSavedDocument(3)).resolves.toMatchObject({ id: 3, messages: [] });
    await expect(deleteSavedDocument(3)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("passes on not-found errors", async () => {
    stubFetch({ "GET /api/documents/9": () => json(404, { detail: "Document not found." }) });
    await expect(getSavedDocument(9)).rejects.toThrow("Document not found.");
  });
});
