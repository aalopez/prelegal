import type { Party } from "@/lib/documents";

/** Shown in place of a value the user has not provided yet. */
export const BLANK = "\\_\\_\\_\\_\\_\\_\\_\\_";

/** Escape characters that would be interpreted as Markdown/HTML in user text. */
export function esc(text: string): string {
  return text.replace(/([\\`*_{}\[\]<>#|])/g, "\\$1").replace(/\r?\n/g, " ");
}

export function orBlank(text: string): string {
  return text.trim() ? esc(text.trim()) : BLANK;
}

export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return BLANK;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  // Date.UTC rolls impossible dates over (2026-02-31 -> March 3); show a blank instead.
  if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return BLANK;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

export function years(n: number): string {
  const v = Number.isFinite(n) && n > 0 ? n : 1;
  return `${v} year${v === 1 ? "" : "s"}`;
}

/** The signature block: one column per party, headed by its role. */
export function signatureTable(roles: readonly [string, string], p1: Party, p2: Party): string {
  const row = (label: string, a: string, b: string) => `| ${label} | ${a} | ${b} |`;
  const cell = (s: string) => (s.trim() ? esc(s.trim()) : "&nbsp;");
  const date = (s: string) => (s ? formatDate(s) : "&nbsp;");
  return [
    `|  | ${roles[0].toUpperCase()} | ${roles[1].toUpperCase()} |`,
    "|:--- | :----: | :----: |",
    row("Signature", "&nbsp;", "&nbsp;"),
    row("Print Name", cell(p1.name), cell(p2.name)),
    row("Title", cell(p1.title), cell(p2.title)),
    row("Company", cell(p1.company), cell(p2.company)),
    row("Notice Address", cell(p1.noticeAddress), cell(p2.noticeAddress)),
    row("Date", date(p1.date), date(p2.date)),
  ].join("\n");
}
