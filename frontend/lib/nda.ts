export interface Party {
  name: string;
  title: string;
  company: string;
  noticeAddress: string;
  date: string;
}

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
  party1: Party;
  party2: Party;
}

const emptyParty: Party = { name: "", title: "", company: "", noticeAddress: "", date: "" };

export function defaultValues(effectiveDate = ""): NdaValues {
  return {
    purpose: "Evaluating whether to enter into a business relationship with the other party.",
    effectiveDate,
    termKind: "expires",
    termYears: 1,
    confidentialityKind: "years",
    confidentialityYears: 1,
    governingLaw: "",
    jurisdiction: "",
    modifications: "",
    party1: { ...emptyParty },
    party2: { ...emptyParty },
  };
}

/** Today's date in the user's local timezone as yyyy-mm-dd. */
export function todayISO(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const BLANK = "\\_\\_\\_\\_\\_\\_\\_\\_";

/** Escape characters that would be interpreted as Markdown/HTML in user text. */
function esc(text: string): string {
  return text.replace(/([\\`*_{}\[\]<>#|])/g, "\\$1").replace(/\r?\n/g, " ");
}

function orBlank(text: string): string {
  return text.trim() ? esc(text.trim()) : BLANK;
}

export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return BLANK;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

function years(n: number): string {
  const v = Number.isFinite(n) && n > 0 ? n : 1;
  return `${v} year${v === 1 ? "" : "s"}`;
}

function replaceOnce(text: string, search: string, replacement: string): string {
  if (!text.includes(search)) throw new Error(`Template placeholder not found: ${search}`);
  return text.replace(search, () => replacement);
}

// Plain-text markers: GFM task-list inputs and Unicode boxes both break in the PDF export.
const check = (on: boolean) => (on ? "\\[X\\]" : "\\[ \\]");

export function termText(v: NdaValues): string {
  return v.termKind === "expires"
    ? `${years(v.termYears)} from Effective Date`
    : "until terminated in accordance with the terms of the MNDA";
}

export function confidentialityText(v: NdaValues): string {
  return v.confidentialityKind === "years"
    ? `${years(v.confidentialityYears)} from Effective Date, but in the case of trade secrets until Confidential Information is no longer considered a trade secret under applicable laws`
    : "in perpetuity";
}

/** Fills the Cover Page template with the user's values. */
export function fillCoverPage(template: string, v: NdaValues): string {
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
  const row = (label: string, a: string, b: string) => `| ${label} | ${a} | ${b} |`;
  const p1 = v.party1;
  const p2 = v.party2;
  const cell = (s: string) => (s.trim() ? esc(s.trim()) : "&nbsp;");
  const table = [
    "|  | PARTY 1 | PARTY 2 |",
    "|:--- | :----: | :----: |",
    row("Signature", "&nbsp;", "&nbsp;"),
    row("Print Name", cell(p1.name), cell(p2.name)),
    row("Title", cell(p1.title), cell(p2.title)),
    row("Company", cell(p1.company), cell(p2.company)),
    row("Notice Address", cell(p1.noticeAddress), cell(p2.noticeAddress)),
    row("Date", p1.date ? formatDate(p1.date) : "&nbsp;", p2.date ? formatDate(p2.date) : "&nbsp;"),
  ].join("\n");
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

export function buildDocument(coverTemplate: string, termsTemplate: string, v: NdaValues): string {
  return `${fillCoverPage(coverTemplate, v)}\n\n---\n\n${fillStandardTerms(termsTemplate, v)}\n`;
}
