"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { buildDocument, defaultValues, fillCoverPage, fillStandardTerms, todayISO, type NdaValues, type Party } from "@/lib/nda";

const input =
  "w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium text-zinc-700">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

function PartyFields({
  title,
  party,
  onChange,
}: {
  title: string;
  party: Party;
  onChange: (p: Party) => void;
}) {
  const set = (k: keyof Party) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange({ ...party, [k]: e.target.value });
  return (
    <fieldset className="space-y-3 rounded border border-zinc-200 p-3">
      <legend className="px-1 text-sm font-semibold text-zinc-900">{title}</legend>
      <Field label="Print name">
        <input className={input} value={party.name} onChange={set("name")} />
      </Field>
      <Field label="Title">
        <input className={input} value={party.title} onChange={set("title")} />
      </Field>
      <Field label="Company">
        <input className={input} value={party.company} onChange={set("company")} />
      </Field>
      <Field label="Notice address (email or postal)">
        <textarea className={input} rows={2} value={party.noticeAddress} onChange={set("noticeAddress")} />
      </Field>
      <Field label="Signing date">
        <input type="date" className={input} value={party.date} onChange={set("date")} />
      </Field>
    </fieldset>
  );
}

// US Letter in points; content is scaled from a PDF_WINDOW_WIDTH-px-wide render into the margins.
const PDF_MARGIN = 48;
const PDF_CONTENT_WIDTH = 612 - 2 * PDF_MARGIN;
const PDF_WINDOW_WIDTH = 740;
const PDF_PAGE_CONTENT_HEIGHT_PX = Math.floor(((792 - 2 * PDF_MARGIN) * PDF_WINDOW_WIDTH) / PDF_CONTENT_WIDTH);

const subscribeNever = () => () => {};

export default function NdaCreator({
  coverTemplate,
  termsTemplate,
}: {
  coverTemplate: string;
  termsTemplate: string;
}) {
  // "Today" is "" on the server/prerender and the local date on the client.
  const today = useSyncExternalStore(subscribeNever, todayISO, () => "");
  const [edited, setEdited] = useState<NdaValues>(() => defaultValues());
  const v = useMemo(
    () => (edited.effectiveDate ? edited : { ...edited, effectiveDate: today }),
    [edited, today],
  );
  const update = <K extends keyof NdaValues>(k: K, val: NdaValues[K]) => setEdited((p) => ({ ...p, [k]: val }));

  const coverMarkdown = useMemo(() => fillCoverPage(coverTemplate, v), [coverTemplate, v]);
  const termsMarkdown = useMemo(() => fillStandardTerms(termsTemplate, v), [termsTemplate, v]);
  const markdown = useMemo(() => buildDocument(coverTemplate, termsTemplate, v), [coverTemplate, termsTemplate, v]);

  const pdfSource = useRef<HTMLDivElement>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const downloadPdf = async () => {
    if (!pdfSource.current) return;
    setPdfBusy(true);
    try {
      // Loaded on demand: jsPDF + html2canvas are large and only needed here.
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "pt", format: "letter" });
      await doc.html(pdfSource.current, {
        margin: [PDF_MARGIN, PDF_MARGIN, PDF_MARGIN, PDF_MARGIN],
        autoPaging: "text",
        width: PDF_CONTENT_WIDTH,
        windowWidth: PDF_WINDOW_WIDTH,
      });
      doc.save("Mutual-NDA.pdf");
    } catch (err) {
      console.error("PDF generation failed", err);
      alert("Sorry, the PDF could not be generated. You can download the Markdown version instead.");
    } finally {
      setPdfBusy(false);
    }
  };

  const downloadMarkdown = () => {
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "Mutual-NDA.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  const years = (kind: string, n: number, set: (n: number) => void, enabled: boolean) => (
    <input
      type="number"
      min={1}
      className={`${input} w-20`}
      value={n}
      disabled={!enabled}
      aria-label={`${kind} years`}
      onChange={(e) => set(Math.max(1, Math.floor(Number(e.target.value)) || 1))}
    />
  );

  return (
    <div className="flex min-h-screen flex-col bg-zinc-100 text-zinc-900 lg:flex-row">
      <aside className="space-y-4 border-b border-zinc-200 bg-white p-5 print:hidden lg:h-screen lg:w-[26rem] lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div>
          <h1 className="text-xl font-semibold">Mutual NDA Creator</h1>
          <p className="text-sm text-zinc-600">Fill in the details; the agreement updates as you type.</p>
        </div>

        <Field label="Purpose">
          <textarea className={input} rows={3} value={v.purpose} onChange={(e) => update("purpose", e.target.value)} />
        </Field>
        <Field label="Effective date">
          <input type="date" className={input} value={v.effectiveDate} onChange={(e) => update("effectiveDate", e.target.value)} />
        </Field>

        <fieldset className="space-y-2 text-sm">
          <legend className="font-medium text-zinc-700">MNDA term</legend>
          <div className="flex items-center gap-2">
            <input type="radio" name="term" checked={v.termKind === "expires"} onChange={() => update("termKind", "expires")} aria-label="Expires" />
            <span>Expires</span>
            {years("Term", v.termYears, (n) => update("termYears", n), v.termKind === "expires")}
            <span>year(s) from effective date</span>
          </div>
          <label className="flex items-center gap-2">
            <input type="radio" name="term" checked={v.termKind === "continues"} onChange={() => update("termKind", "continues")} />
            Continues until terminated
          </label>
        </fieldset>

        <fieldset className="space-y-2 text-sm">
          <legend className="font-medium text-zinc-700">Term of confidentiality</legend>
          <div className="flex items-center gap-2">
            <input type="radio" name="conf" checked={v.confidentialityKind === "years"} onChange={() => update("confidentialityKind", "years")} aria-label="Fixed years" />
            {years("Confidentiality", v.confidentialityYears, (n) => update("confidentialityYears", n), v.confidentialityKind === "years")}
            <span>year(s) from effective date</span>
          </div>
          <label className="flex items-center gap-2">
            <input type="radio" name="conf" checked={v.confidentialityKind === "perpetuity"} onChange={() => update("confidentialityKind", "perpetuity")} />
            In perpetuity
          </label>
        </fieldset>

        <Field label="Governing law (state)">
          <input className={input} placeholder="e.g. Delaware" value={v.governingLaw} onChange={(e) => update("governingLaw", e.target.value)} />
        </Field>
        <Field label="Jurisdiction">
          <input className={input} placeholder="e.g. courts located in New Castle, DE" value={v.jurisdiction} onChange={(e) => update("jurisdiction", e.target.value)} />
        </Field>
        <Field label="MNDA modifications">
          <textarea className={input} rows={3} value={v.modifications} onChange={(e) => update("modifications", e.target.value)} />
        </Field>

        <PartyFields title="Party 1" party={v.party1} onChange={(p) => update("party1", p)} />
        <PartyFields title="Party 2" party={v.party2} onChange={(p) => update("party2", p)} />
      </aside>

      <main className="flex-1 p-4 lg:h-screen lg:overflow-y-auto print:h-auto print:overflow-visible print:p-0">
        <div className="mx-auto mb-3 flex max-w-3xl justify-end gap-2 print:hidden">
          <button onClick={downloadPdf} disabled={pdfBusy} className="rounded bg-blue-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60">
            {pdfBusy ? "Generating PDF…" : "Download PDF"}
          </button>
          <button onClick={downloadMarkdown} className="rounded border border-blue-700 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50">
            Download Markdown
          </button>
        </div>
        <article
          data-testid="nda-preview"
          className="nda-doc mx-auto max-w-3xl rounded bg-white p-8 shadow print:max-w-none print:rounded-none print:p-0 print:shadow-none"
        >
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
        </article>
        {/* Off-screen, Tailwind-free copy used as the PDF source (html2canvas can't parse Tailwind v4's oklch colors). */}
        <div aria-hidden className="print:hidden" style={{ position: "fixed", left: -10000, top: 0 }}>
          <div ref={pdfSource} className="nda-doc" style={{ width: PDF_WINDOW_WIDTH, background: "#fff", color: "#111" }}>
            {/* The Cover Page fills exactly one page so the Standard Terms start on the next one. */}
            <div className="nda-pdf-cover" style={{ minHeight: PDF_PAGE_CONTENT_HEIGHT_PX }}>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{coverMarkdown}</ReactMarkdown>
            </div>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{termsMarkdown}</ReactMarkdown>
          </div>
        </div>
      </main>
    </div>
  );
}
