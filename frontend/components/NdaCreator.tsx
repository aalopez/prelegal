"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ChatPanel from "@/components/ChatPanel";
import { buildDocument, defaultValues, fillCoverPage, fillStandardTerms, todayISO, type NdaValues } from "@/lib/nda";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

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

  const coverMarkdown = useMemo(() => fillCoverPage(coverTemplate, v), [coverTemplate, v]);
  const termsMarkdown = useMemo(() => fillStandardTerms(termsTemplate, v), [termsTemplate, v]);
  const markdown = useMemo(() => buildDocument(coverTemplate, termsTemplate, v), [coverTemplate, termsTemplate, v]);

  const [pdfBusy, setPdfBusy] = useState(false);

  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      // Loaded on demand: the PDF engine is large and only needed here.
      const [{ pdf }, { NdaPdf }] = await Promise.all([import("@react-pdf/renderer"), import("@/lib/pdf")]);
      const blob = await pdf(<NdaPdf cover={coverMarkdown} terms={termsMarkdown} />).toBlob();
      saveBlob(blob, "Mutual-NDA.pdf");
    } catch (err) {
      console.error("PDF generation failed", err);
      alert("Sorry, the PDF could not be generated. You can download the Markdown version instead.");
    } finally {
      setPdfBusy(false);
    }
  };

  const downloadMarkdown = () => saveBlob(new Blob([markdown], { type: "text/markdown;charset=utf-8" }), "Mutual-NDA.md");

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-zinc-100 text-zinc-900 lg:flex-row">
      <aside className="flex h-[70vh] flex-col border-b border-zinc-200 bg-white p-5 print:hidden lg:h-full lg:min-h-0 lg:w-[26rem] lg:shrink-0 lg:border-b-0 lg:border-r">
        <div>
          <h1 className="text-xl font-semibold text-navy">Mutual NDA Assistant</h1>
          <p className="text-sm text-muted">Chat with the AI; the agreement updates as you answer.</p>
        </div>
        <ChatPanel values={v} today={today} onValues={setEdited} />
      </aside>

      <main className="flex-1 p-4 lg:h-full lg:min-h-0 lg:overflow-y-auto print:h-auto print:overflow-visible print:p-0">
        <div className="mx-auto mb-3 flex max-w-3xl justify-end gap-2 print:hidden">
          <button onClick={downloadPdf} disabled={pdfBusy} className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-60">
            {pdfBusy ? "Generating PDF…" : "Download PDF"}
          </button>
          <button onClick={downloadMarkdown} className="rounded border border-primary px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10">
            Download Markdown
          </button>
        </div>
        <article
          data-testid="nda-preview"
          className="nda-doc mx-auto max-w-3xl rounded bg-white p-8 shadow print:max-w-none print:rounded-none print:p-0 print:shadow-none"
        >
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
        </article>
      </main>
    </div>
  );
}
