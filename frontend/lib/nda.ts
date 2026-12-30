// The Mutual NDA fills its own Cover Page template and substitutes values into
// its Standard Terms; the other documents use the generic path in documents.ts.
import type { DocValues } from "@/lib/documents";
import { BLANK, esc, formatDate, orBlank, signatureTable, years } from "@/lib/markdown";

export interface NdaValues {
  purpose: string;
  effectiveDate: string; // ISO yyyy-mm-dd
  termKind: "expires" | "continues";
  termYears: number;
  confidentialityKind: "years" | "perpetuity";
  confidentialityYears: number;
  governingLaw: string;
  jurisdiction: string;
  modifications: string;
  party1: DocValues["party1"];
  party2: DocValues["party2"];
}

/** The NDA view of generic document values (the registry's "mutual-nda" fields). */
export function toNdaValues(v: DocValues): NdaValues {
  const t = v.terms;
  return {
    purpose: t.purpose ?? "",
    effectiveDate: v.effectiveDate,
    termKind: t.termKind === "continues" ? "continues" : "expires",
    termYears: Number(t.termYears) || 1,
    confidentialityKind: t.confidentialityKind === "perpetuity" ? "perpetuity" : "years",
    confidentialityYears: Number(t.confidentialityYears) || 1,
    governingLaw: v.governingLaw,
    jurisdiction: v.chosenCourts,
    modifications: t.modifications ?? "",
    party1: v.party1,
    party2: v.party2,
  };
}

function replaceOnce(text: string, search: string, replacement: string): string {
  if (!text.includes(search)) throw new Error(`Template placeholder not found: ${search}`);
  return text.replace(search, () => replacement);
}

// Plain-text markers: GFM task-list inputs and Unicode boxes both break in the PDF export.
const check = (on: boolean) => (on ? "\\[X\\]" : "\\[ \\]");

function termText(v: NdaValues): string {
  return v.termKind === "expires"
    ? `${years(v.termYears)} from Effective Date`
    : "until terminated in accordance with the terms of the MNDA";
}

function confidentialityText(v: NdaValues): string {
  return v.confidentialityKind === "years"
    ? `${years(v.confidentialityYears)} from Effective Date, but in the case of trade secrets until Confidential Information is no longer considered a trade secret under applicable laws`
    : "in perpetuity";
}

/** Fills the Cover Page template with the user's values; ``roles`` head the signature table. */
export function fillCoverPage(template: string, v: NdaValues, roles: readonly [string, string]): string {
  let t = template.replace(/<label>.*?<\/label>\n?/g, "");
  t = replaceOnce(
    t,
    "[Evaluating whether to enter into a business relationship with the other party.]",
    v.purpose.trim() ? esc(v.purpose.trim()) : BLANK,
  );
  t = replaceOnce(t, "[Today’s date]", formatDate(v.effectiveDate));
  t = replaceOnce(
    t,
    /- \[x\]\s+Expires \[1 year\(s\)\] from Effective Date\.\n- \[ \]\s+Continues until terminated in accordance with the terms of the MNDA\./.exec(t)?.[0] ?? "<<missing MNDA Term>>",
    `- ${check(v.termKind === "expires")} Expires ${years(v.termYears)} from Effective Date.\n- ${check(v.termKind === "continues")} Continues until terminated in accordance with the terms of the MNDA.`,
  );
  t = replaceOnce(
    t,
    /- \[x\]\s+\[1 year\(s\)\] from Effective Date, but[^\n]*\n- \[ \]\s+In perpetuity\./.exec(t)?.[0] ?? "<<missing Term of Confidentiality>>",
    `- ${check(v.confidentialityKind === "years")} ${years(v.confidentialityYears)} from Effective Date, but in the case of trade secrets until Confidential Information is no longer considered a trade secret under applicable laws.\n- ${check(v.confidentialityKind === "perpetuity")} In perpetuity.`,
  );
  t = replaceOnce(t, "Governing Law: [Fill in state]", `Governing Law: ${orBlank(v.governingLaw)}`);
  t = replaceOnce(
    t,
    /Jurisdiction: \[[^\n]*\]/.exec(t)?.[0] ?? "<<missing Jurisdiction>>",
    `Jurisdiction: ${orBlank(v.jurisdiction)}`,
  );
  t = replaceOnce(
    t,
    "List any modifications to the MNDA",
    v.modifications.trim() ? esc(v.modifications.trim()) : "None.",
  );
  const tableStart = t.indexOf("|| PARTY 1");
  const tableEnd = t.indexOf("Common Paper Mutual Non-Disclosure Agreement (Version");
  if (tableStart < 0 || tableEnd < 0) throw new Error("Template signature table not found");
  const table = signatureTable(roles, v.party1, v.party2);
  return t.slice(0, tableStart) + table + "\n\n" + t.slice(tableEnd);
}

/** Fills the Standard Terms, resolving references to Cover Page terms. */
export function fillStandardTerms(template: string, v: NdaValues): string {
  const values: Record<string, string> = {
    Purpose: v.purpose.trim() ? esc(v.purpose.trim().replace(/\.$/, "")) : BLANK,
    "Effective Date": formatDate(v.effectiveDate),
    "MNDA Term": termText(v),
    "Term of Confidentiality": confidentialityText(v),
    "Governing Law": orBlank(v.governingLaw),
    Jurisdiction: orBlank(v.jurisdiction),
  };
  return template.replace(
    /<span class="coverpage_link">([^<]+)<\/span>/g,
    (_, key: string) => {
      if (!(key in values)) throw new Error(`Unknown cover page reference: ${key}`);
      return `**${values[key]}**`;
    },
  );
}
