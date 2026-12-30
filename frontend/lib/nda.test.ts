import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { todayISO } from "./documents";
import { formatDate } from "./markdown";
import { fillCoverPage, fillStandardTerms, type NdaValues } from "./nda";

const cover = readFileSync("content/Mutual-NDA-coverpage.md", "utf8");
const terms = readFileSync("content/Mutual-NDA.md", "utf8");

const emptyParty = { name: "", title: "", company: "", noticeAddress: "", date: "" };
const defaultValues = (effectiveDate = ""): NdaValues => ({
  purpose: "Evaluating whether to enter into a business relationship with the other party.",
  effectiveDate,
  termKind: "expires",
  termYears: 1,
  confidentialityKind: "years",
  confidentialityYears: 1,
  governingLaw: "",
  jurisdiction: "",
  modifications: "",
  party1: emptyParty,
  party2: emptyParty,
});

const values = (): NdaValues => ({
  ...defaultValues("2026-03-04"),
  purpose: "Exploring a *joint* venture.",
  governingLaw: "Delaware",
  jurisdiction: "courts located in New Castle, DE",
  party1: { name: "Ann", title: "CEO", company: "Acme", noticeAddress: "a@acme.com", date: "2026-03-04" },
  party2: { name: "Bob", title: "CTO", company: "Globex", noticeAddress: "b@globex.com", date: "" },
});

describe("fillCoverPage", () => {
  it("fills every placeholder", () => {
    const out = fillCoverPage(cover, values());
    expect(out).not.toMatch(/\[Fill in|\[Today|<label>|\[1 year/);
    expect(out).toContain("March 4, 2026");
    expect(out).toContain("Governing Law: Delaware");
    expect(out).toContain("Jurisdiction: courts located in New Castle, DE");
    expect(out).toContain("Exploring a \\*joint\\* venture.");
    expect(out).toContain("| Print Name | Ann | Bob |");
  });

  it("toggles term options", () => {
    const v = { ...values(), termKind: "continues" as const, confidentialityKind: "perpetuity" as const };
    const out = fillCoverPage(cover, v);
    expect(out).toContain("- \\[ \\] Expires 1 year from Effective Date.");
    expect(out).toContain("- \\[X\\] Continues until terminated");
    expect(out).toContain("- \\[X\\] In perpetuity.");
  });

  it("pluralizes years and shows blanks for missing values", () => {
    const out = fillCoverPage(cover, { ...defaultValues(), termYears: 3 });
    expect(out).toContain("Expires 3 years from Effective Date");
    expect(out).toContain("Governing Law: \\_");
  });
});

describe("fillStandardTerms", () => {
  it("replaces all cover page references", () => {
    const out = fillStandardTerms(terms, values());
    expect(out).not.toContain("coverpage_link");
    expect(out).toContain("**Delaware**");
    expect(out).toContain("**March 4, 2026**");
  });
});

describe("misc", () => {
  it("todayISO uses local date parts", () => {
    expect(todayISO(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
  it("formatDate handles invalid input", () => {
    expect(formatDate("")).toContain("\\_");
  });
});
