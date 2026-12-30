"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ChatPanel from "@/components/ChatPanel";
import { DOCUMENTS, emptyValues, getDocument, renderDocument, todayISO, type DocValues } from "@/lib/documents";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const subscribeNever = () => () => {};

/** Shown until the user has chosen a document in the chat. */
function SupportedDocuments() {
  return (
    <div className="mx-auto max-w-3xl rounded bg-white p-8 shadow">
      <h2 className="text-lg font-semibold text-navy">Your document will appear here</h2>
      <p className="mt-1 text-sm text-muted">Tell the assistant what you need. It can draft:</p>
      <ul className="mt-4 space-y-2 text-sm">
        {DOCUMENTS.map((d) => (
          <li key={d.id}>
            <span className="font-medium text-zinc-900">{d.name}</span>
            <span className="text-muted"> - {d.description}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function DocumentCreator({ templates }: { templates: Record<string, string> }) {
  // "Today" is "" on the server/prerender and the local date on the client.
  const today = useSyncExternalStore(subscribeNever, todayISO, () => "");
  const [edited, setEdited] = useState<DocValues>(emptyValues);
  const v = useMemo(
    () => (edited.effectiveDate ? edited : { ...edited, effectiveDate: today }),
    [edited, today],
  );

  const doc = getDocument(v.documentType);
  const rendered = useMemo(() => (doc ? renderDocument(doc, v, templates) : null), [doc, v, templates]);

  const [pdfBusy, setPdfBusy] = useState(false);

  const downloadPdf = async () => {
    if (!doc || !rendered) return;
    setPdfBusy(true);
    try {
      // Loaded on demand: the PDF engine is large and only needed here.
      const [{ pdf }, { DocumentPdf }] = await Promise.all([import("@react-pdf/renderer"), import("@/lib/pdf")]);
      const blob = await pdf(<DocumentPdf title={doc.name} cover={rendered.cover} terms={rendered.terms} />).toBlob();
      saveBlob(blob, `${doc.filename}.pdf`);
    } catch (err) {
      console.error("PDF generation failed", err);
      alert("Sorry, the PDF could not be generated. You can download the Markdown version instead.");
    } finally {
      setPdfBusy(false);
    }
  };

  const downloadMarkdown = () => {
    if (!doc || !rendered) return;
    saveBlob(new Blob([rendered.markdown], { type: "text/markdown;charset=utf-8" }), `${doc.filename}.md`);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-zinc-100 text-zinc-900 lg:flex-row">
      <aside className="flex h-[70vh] flex-col border-b border-zinc-200 bg-white p-5 print:hidden lg:h-full lg:min-h-0 lg:w-[26rem] lg:shrink-0 lg:border-b-0 lg:border-r">
        <div>
          <h1 className="text-xl font-semibold text-navy">{doc ? doc.name : "Legal Document Assistant"}</h1>
          <p className="text-sm text-muted">Chat with the AI; the document updates as you answer.</p>
        </div>
        <ChatPanel values={v} today={today} onValues={setEdited} />
      </aside>

      <main className="flex-1 p-4 lg:h-full lg:min-h-0 lg:overflow-y-auto print:h-auto print:overflow-visible print:p-0">
        <div className="mx-auto mb-3 flex max-w-3xl justify-end gap-2 print:hidden">
          <button onClick={downloadPdf} disabled={!rendered || pdfBusy} className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-60">
            {pdfBusy ? "Generating PDF…" : "Download PDF"}
          </button>
          <button onClick={downloadMarkdown} disabled={!rendered} className="rounded border border-primary px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10 disabled:opacity-60">
            Download Markdown
          </button>
        </div>
        {rendered && (
          // In the app, not the document: a disclaimer does not belong in a contract the parties sign.
          <p role="note" className="mx-auto mb-3 max-w-3xl rounded border-l-4 border-accent bg-white px-3 py-2 text-sm text-zinc-700 print:hidden">
            This draft is generated from Common Paper templates and is not legal advice. Have a lawyer review it
            before signing.
          </p>
        )}
        {rendered ? (
          <article
            data-testid="document-preview"
            className="legal-doc mx-auto max-w-3xl rounded bg-white p-8 shadow print:max-w-none print:rounded-none print:p-0 print:shadow-none"
          >
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{rendered.markdown}</ReactMarkdown>
          </article>
        ) : (
          <SupportedDocuments />
        )}
      </main>
    </div>
  );
}
