/**
 * Every generated document is a draft. The notice is shown in the app and added
 * to downloads, but kept out of `renderDocument` so the contract text itself
 * (and its golden fixtures) stays exactly the template's.
 */
export const DRAFT_NOTICE =
  "Draft for review: generated from Common Paper standard templates. This is not legal advice; " +
  "have a qualified lawyer review it before anyone signs or relies on it.";

/** The Markdown download: the notice as a quote above the document. */
export function withDraftNotice(markdown: string): string {
  return `> **${DRAFT_NOTICE}**\n\n${markdown}`;
}
