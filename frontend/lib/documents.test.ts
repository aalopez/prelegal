import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DOCUMENTS,
  emptyValues,
  getDocument,
  keyTermsCover,
  renderDocument,
  stripTemplateMarkup,
  templateFiles,
  todayISO,
  type DocValues,
} from "./documents";

const templates = Object.fromEntries(templateFiles().map((f) => [f, readFileSync(`content/${f}`, "utf8")]));
const fixture = (name: string) => readFileSync(`lib/__fixtures__/${name}.md`, "utf8");
const nda = getDocument("mutual-nda")!;
const ndaDefaults = () => Object.fromEntries(nda.fields.map((f) => [f.id, f.default ?? ""]));

const party = (name: string, company: string, noticeAddress: string, date = "") => ({
  name, title: name === "Ann" ? "CEO" : "CTO", company, noticeAddress, date,
});

describe("Mutual NDA (golden output from before the generic registry)", () => {
  const full: DocValues = {
    ...emptyValues(),
    documentType: "mutual-nda",
    effectiveDate: "2026-03-04",
    governingLaw: "Delaware",
    chosenCourts: "courts located in New Castle, DE",
    party1: party("Ann", "Acme", "a@acme.com", "2026-03-04"),
    party2: party("Bob", "Globex", "b@globex.com"),
    terms: { ...ndaDefaults(), purpose: "Exploring a *joint* venture.", modifications: "Section 3 | <b>amended</b>" },
  };

  it("renders the defaults identically", () => {
    const v = { ...emptyValues(), documentType: "mutual-nda", effectiveDate: "2026-01-02", terms: ndaDefaults() };
    expect(renderDocument(nda, v, templates).markdown).toBe(fixture("nda-defaults"));
  });

  it("renders filled values identically", () => {
    expect(renderDocument(nda, full, templates).markdown).toBe(fixture("nda-full"));
  });

  it("renders the alternative term options identically", () => {
    const v = { ...full, terms: { ...full.terms, termKind: "continues", confidentialityKind: "perpetuity", termYears: "3", confidentialityYears: "5" } };
    expect(renderDocument(nda, v, templates).markdown).toBe(fixture("nda-continues"));
  });
});

describe("stripTemplateMarkup", () => {
  it("bolds defined terms and headings, and keeps anchors as text", () => {
    const out = stripTemplateMarkup(
      '1. <span class="header_2" id="1">Service</span>\n' +
        '    1. <span class="header_3" id="1.1">Access.</span> During the <span class="orderform_link">Subscription Period</span>, ' +
        '<span class="coverpage_link">Customer’s</span> users may <span id="1.1.a">use</span> it. <span id="4.1"></span>',
    );
    expect(out).toBe("1. **Service**\n    1. **Access.** During the **Subscription Period**, **Customer’s** users may use it. ");
  });

  it("does not nest bold inside text that is already bold", () => {
    const out = stripTemplateMarkup('**Liability is capped at the <span class="keyterms_link">General Cap Amount</span>.** Then <span class="keyterms_link">DPA</span>.');
    expect(out).toBe("**Liability is capped at the General Cap Amount.** Then **DPA**.");
  });

  it("keeps lettered sub-items on their own lines", () => {
    const out = stripTemplateMarkup("    1. Restrictions.\n        a. First.\n        b. Second.\n\n2. Next");
    expect(out).toBe("    1. Restrictions.\\\n        a. First.\\\n        b. Second.\n\n2. Next");
  });

  it("rejects markup it does not understand", () => {
    expect(() => stripTemplateMarkup('<span class="x"><b>nested</b></span>')).toThrow(/Unsupported markup/);
  });
});

describe("keyTermsCover", () => {
  const csa = getDocument("csa")!;

  it("lists the parties, key terms and signature block with blanks for missing values", () => {
    const v: DocValues = {
      ...emptyValues(),
      documentType: "csa",
      effectiveDate: "2026-03-04",
      governingLaw: "Delaware",
      party1: party("Ann", "Acme *Cloud*", "a@acme.com"),
      terms: { orderDate: "2026-04-01", subscriptionPeriod: "1 year" },
    };
    const out = keyTermsCover(csa, v);
    expect(out).toMatch(/^# Cloud Service Agreement\n/);
    expect(out).toContain("**Provider:** Acme \\*Cloud\\*");
    expect(out).toContain("**Customer:** \\_\\_");
    expect(out).toContain("**Effective Date:** March 4, 2026");
    expect(out).toContain("**Governing Law:** Delaware");
    expect(out).toContain("**Chosen Courts:** \\_\\_");
    expect(out).toContain("**Order Date:** April 1, 2026");
    expect(out).toContain("**Subscription Period:** 1 year");
    expect(out).toContain("|  | PROVIDER | CUSTOMER |");
    expect(out).toContain("CC BY 4.0");
  });

  it("uses the document's own labels and shared fields", () => {
    const out = keyTermsCover(getDocument("baa")!, { ...emptyValues(), documentType: "baa" });
    expect(out).toContain("**BAA Effective Date:**");
    expect(out).not.toContain("Governing Law");
    expect(out).toContain("|  | PROVIDER | COMPANY |");
  });
});

describe("every document", () => {
  it("has a unique id and its templates", () => {
    expect(new Set(DOCUMENTS.map((d) => d.id)).size).toBe(DOCUMENTS.length);
    expect(DOCUMENTS).toHaveLength(11);
    for (const f of templateFiles()) expect(templates[f]).toBeTruthy();
  });

  it.each(DOCUMENTS.map((d) => [d.id, d] as const))("%s renders without leftover markup", (_, doc) => {
    const filled = Object.fromEntries(doc.fields.map((f) => [f.id, f.default || (f.type === "date" ? "2026-05-06" : `value for ${f.id}`)]));
    for (const terms of [{}, filled]) {
      const { markdown } = renderDocument(doc, { ...emptyValues(), documentType: doc.id, terms }, templates);
      expect(markdown).not.toMatch(/<span|<label|_link/);
      expect(markdown).toContain(doc.cover ? "Mutual Non-Disclosure Agreement" : `# ${doc.name}`);
      if (!doc.cover) for (const f of doc.fields) expect(markdown).toContain(`**${f.label}:**`);
    }
  });

  it("todayISO uses local date parts", () => {
    expect(todayISO(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });

  it("throws if a template was not loaded", () => {
    expect(() => renderDocument(getDocument("csa")!, emptyValues(), {})).toThrow(/Template not loaded/);
  });
});
