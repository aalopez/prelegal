import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DRAFT_NOTICE, withDraftNotice } from "./disclaimer";
import { DOCUMENTS, emptyValues, renderDocument, templateFiles } from "./documents";

const templates = Object.fromEntries(templateFiles().map((f) => [f, readFileSync(`content/${f}`, "utf8")]));

describe("draft notice", () => {
  it("says the document is a draft subject to legal review", () => {
    expect(DRAFT_NOTICE).toMatch(/draft/i);
    expect(DRAFT_NOTICE).toMatch(/not legal advice/);
    expect(DRAFT_NOTICE).toMatch(/lawyer review/);
  });

  it("goes above the Markdown download as a quote, leaving the document unchanged", () => {
    const out = withDraftNotice("# Agreement\n\nText");
    expect(out).toBe(`> **${DRAFT_NOTICE}**\n\n# Agreement\n\nText`);
  });

  it("is never part of the rendered contract itself", () => {
    for (const doc of DOCUMENTS) {
      const { markdown } = renderDocument(doc, { ...emptyValues(), documentType: doc.id }, templates);
      expect(markdown).not.toContain(DRAFT_NOTICE);
    }
  });
});
