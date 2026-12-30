// The documents Prelegal drafts. The registry is shared with the backend
// (backend/app/documents.json, copied into content/ by scripts/sync-templates.mjs);
// DocValues mirrors DocValues in backend/app/documents.py.
import registry from "@/content/documents.json";
import { BLANK, esc, formatDate, orBlank, signatureTable, years } from "@/lib/markdown";
import { fillCoverPage, fillStandardTerms, toNdaValues } from "@/lib/nda";

export type SharedId = "effectiveDate" | "governingLaw" | "chosenCourts";

export interface FieldSpec {
  id: string;
  label: string;
  description: string;
  type?: "text" | "date" | "years" | "choice";
  required?: boolean;
  default?: string;
  options?: string[];
}

export interface DocumentSpec {
  id: string;
  name: string;
  description: string;
  filename: string;
  /** Its own Cover Page template (the Mutual NDA); otherwise a key-terms cover page is generated. */
  cover?: string;
  terms: string;
  roles: [string, string];
  /** The shared fields this document uses, with their label in it. */
  shared: Partial<Record<SharedId, string>>;
  fields: FieldSpec[];
}

export interface Party {
  name: string;
  title: string;
  company: string;
  noticeAddress: string;
  date: string;
}

export interface DocValues {
  /** "" until the user has chosen a document in the chat. */
  documentType: string;
  effectiveDate: string; // ISO yyyy-mm-dd
  governingLaw: string;
  chosenCourts: string;
  party1: Party;
  party2: Party;
  /** The document's own fields, by field id. */
  terms: Record<string, string>;
}

export const DOCUMENTS = registry.documents as DocumentSpec[];
/** Type and description of the shared fields; each document gives its own label. */
const SHARED_FIELDS = registry.sharedFields as Record<SharedId, Omit<FieldSpec, "id">>;

export function getDocument(id: string): DocumentSpec | undefined {
  return DOCUMENTS.find((d) => d.id === id);
}

/** Every template file the documents use. */
export function templateFiles(): string[] {
  return [...new Set(DOCUMENTS.flatMap((d) => (d.cover ? [d.cover, d.terms] : [d.terms])))];
}

const emptyParty: Party = { name: "", title: "", company: "", noticeAddress: "", date: "" };

export function emptyValues(): DocValues {
  return {
    documentType: "",
    effectiveDate: "",
    governingLaw: "",
    chosenCourts: "",
    party1: { ...emptyParty },
    party2: { ...emptyParty },
    terms: {},
  };
}

/** Today's date in the user's local timezone as yyyy-mm-dd. */
export function todayISO(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// ---- Standard Terms ----

const TOKEN = /\*\*|<span([^>]*)>([^<]*)<\/span>/g;
const LETTERED_ITEM = /^\s+(?:[a-z]|[ivx]+)\.\s/;

/**
 * Turns a template's HTML spans into Markdown: defined terms and section
 * headings become bold (or stay plain inside text that is already bold),
 * anchors become their text. Lettered sub-items, which Markdown would run
 * into one paragraph, are kept on their own lines.
 */
export function stripTemplateMarkup(template: string): string {
  const lines = template.split("\n").map((line) => {
    let bold = false;
    return line.replace(TOKEN, (token, attrs: string | undefined, text: string | undefined) => {
      if (token === "**") {
        bold = !bold;
        return token;
      }
      const emphasised = /class="(?:[a-z]+_link|header_\d)"/.test(attrs ?? "");
      return emphasised && !bold && text ? `**${text}**` : (text ?? "");
    });
  });
  if (lines.some((l) => l.includes("<span"))) throw new Error("Unsupported markup in template");
  return lines
    .map((line, i) => (LETTERED_ITEM.test(lines[i + 1] ?? "") && line.trim() ? `${line}\\` : line))
    .join("\n");
}

// ---- Generated cover page ----

function display(field: FieldSpec, value: string): string {
  switch (field.type) {
    case "date":
      return formatDate(value);
    case "years":
      return value ? years(Number(value)) : BLANK;
    default:
      return orBlank(value);
  }
}

/** A Common Paper style cover page: the parties, the key terms and the signature block. */
export function keyTermsCover(doc: DocumentSpec, v: DocValues): string {
  const shared = (Object.entries(doc.shared) as [SharedId, string][]).map(
    ([id, label]) => `**${label}:** ${display({ ...SHARED_FIELDS[id], id, label }, v[id])}`,
  );
  const terms = doc.fields.map((f) => `**${f.label}:** ${display(f, v.terms[f.id] ?? "")}`);
  return [
    `# ${doc.name}`,
    "## Cover Page",
    `This ${esc(doc.name)} consists of: (1) this Cover Page and (2) the Standard Terms that follow. ` +
      "Terms shown in bold in the Standard Terms have the meanings given on this Cover Page. " +
      "Any modifications of the Standard Terms should be made on this Cover Page, which will control over conflicts with the Standard Terms.",
    "### Parties",
    `**${doc.roles[0]}:** ${orBlank(v.party1.company)}`,
    `**${doc.roles[1]}:** ${orBlank(v.party2.company)}`,
    "### Key Terms",
    ...shared,
    ...terms,
    "### Signatures",
    "By signing this Cover Page, each party agrees to enter into this agreement as of the Effective Date.",
    signatureTable(doc.roles, v.party1, v.party2),
    `Based on the Common Paper ${esc(doc.name)} standard terms, free to use under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).`,
  ].join("\n\n");
}

// ---- The whole document ----

export interface RenderedDocument {
  cover: string;
  terms: string;
  markdown: string;
}

/** Renders ``doc`` from its templates (by file name) and the user's values. */
export function renderDocument(doc: DocumentSpec, v: DocValues, templates: Record<string, string>): RenderedDocument {
  const template = (file: string) => {
    const t = templates[file];
    if (t === undefined) throw new Error(`Template not loaded: ${file}`);
    return t;
  };
  let cover: string, terms: string;
  if (doc.cover) {
    const nda = toNdaValues(v);
    cover = fillCoverPage(template(doc.cover), nda, doc.roles);
    terms = fillStandardTerms(template(doc.terms), nda);
  } else {
    cover = keyTermsCover(doc, v);
    terms = stripTemplateMarkup(template(doc.terms));
  }
  return { cover, terms, markdown: `${cover}\n\n---\n\n${terms}\n` };
}
