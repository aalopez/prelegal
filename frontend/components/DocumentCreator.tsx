"use client";

import { ArrowRight, CloudCheck, Download, FileText, MessageSquare } from "lucide-react";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ChatPanel, { type ChatHandle } from "@/components/ChatPanel";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import type { ChatMessage, ChatResult } from "@/lib/chat";
import { cn, FOCUS_RING } from "@/lib/cn";
import { DRAFT_NOTICE, withDraftNotice } from "@/lib/disclaimer";
import { DOCUMENTS, emptyValues, getDocument, renderDocument, todayISO, type DocValues } from "@/lib/documents";
import type { SavedDocument } from "@/lib/savedDocuments";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const subscribeNever = () => () => {};

/** Shown until the user has chosen a document; picking a card asks the assistant for it. */
function SupportedDocuments({ onPick }: { onPick: (name: string) => void }) {
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 text-center">
        <h2 className="text-xl font-semibold tracking-tight text-navy">Your document will appear here</h2>
        <p className="mt-1 text-sm text-zinc-500">Tell the assistant what you need, or start from one of these standard agreements.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {DOCUMENTS.map((d) => (
          <li key={d.id}>
            <button
              onClick={() => onPick(d.name)}
              className={cn(
                "group flex h-full w-full flex-col rounded-xl border border-zinc-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md",
                FOCUS_RING,
              )}
            >
              <span className="mb-3 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileText aria-hidden className="size-4.5" />
              </span>
              <span className="font-medium text-zinc-900">{d.name}</span>
              <span className="mt-1 flex-1 text-sm text-zinc-500">{d.description}</span>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                Start drafting <ArrowRight aria-hidden className="size-3.5" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The drafting screen: chat on the left, live preview on the right. Each chat
 * turn is saved server-side; `initial` reopens a saved document.
 */
export default function DocumentCreator({ templates, initial }: { templates: Record<string, string>; initial?: SavedDocument }) {
  const toast = useToast();
  // "Today" is "" on the server/prerender and the local date on the client.
  const today = useSyncExternalStore(subscribeNever, todayISO, () => "");
  const [edited, setEdited] = useState<DocValues>(() => initial?.values ?? emptyValues());
  const [messages, setMessages] = useState<ChatMessage[]>(() => initial?.messages ?? []);
  const [documentId, setDocumentId] = useState<number | null>(initial?.id ?? null);
  const [tab, setTab] = useState<"chat" | "document">("chat"); // below the lg breakpoint
  const chat = useRef<ChatHandle>(null);

  const v = useMemo(
    () => (edited.effectiveDate ? edited : { ...edited, effectiveDate: today }),
    [edited, today],
  );
  const doc = getDocument(v.documentType);
  const rendered = useMemo(() => (doc ? renderDocument(doc, v, templates) : null), [doc, v, templates]);

  const onResult = (result: ChatResult) => {
    setEdited(result.values);
    if (result.documentId !== null) setDocumentId(result.documentId);
  };

  const [pdfBusy, setPdfBusy] = useState(false);

  const downloadPdf = async () => {
    if (!doc || !rendered) return;
    setPdfBusy(true);
    try {
      // Loaded on demand: the PDF engine is large and only needed here.
      const [{ pdf }, { DocumentPdf }] = await Promise.all([import("@react-pdf/renderer"), import("@/lib/pdf")]);
      const file = <DocumentPdf title={doc.name} cover={rendered.cover} terms={rendered.terms} notice={DRAFT_NOTICE} />;
      saveBlob(await pdf(file).toBlob(), `${doc.filename}.pdf`);
    } catch (err) {
      console.error("PDF generation failed", err);
      toast("Sorry, the PDF could not be generated. You can download the Markdown version instead.", "error");
    } finally {
      setPdfBusy(false);
    }
  };

  const downloadMarkdown = () => {
    if (!doc || !rendered) return;
    saveBlob(new Blob([withDraftNotice(rendered.markdown)], { type: "text/markdown;charset=utf-8" }), `${doc.filename}.md`);
  };

  const pick = (name: string) => {
    setTab("chat");
    chat.current?.send(`I'd like to create a ${name}.`);
  };

  const tabClass = (t: typeof tab) =>
    cn(
      "flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-sm font-medium",
      FOCUS_RING,
      tab === t ? "bg-white text-navy shadow-sm" : "text-zinc-500",
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="flex gap-1 border-b border-zinc-200 bg-zinc-100 p-1.5 print:hidden lg:hidden" role="group" aria-label="View">
        <button className={tabClass("chat")} aria-pressed={tab === "chat"} onClick={() => setTab("chat")}>
          <MessageSquare aria-hidden className="size-4" /> Chat
        </button>
        <button className={tabClass("document")} aria-pressed={tab === "document"} onClick={() => setTab("document")}>
          <FileText aria-hidden className="size-4" /> Document
        </button>
      </div>

      <aside
        className={cn(
          "min-h-[28rem] flex-1 flex-col bg-zinc-50 print:hidden lg:flex lg:h-full lg:min-h-0 lg:w-[26rem] lg:flex-none lg:border-r lg:border-zinc-200",
          tab === "chat" ? "flex" : "hidden",
        )}
      >
        <div className="border-b border-zinc-200 bg-white px-5 py-4">
          <p className="text-xs font-medium tracking-wide text-primary uppercase">AI drafting assistant</p>
          <h1 className="mt-0.5 truncate text-lg font-semibold text-navy">{doc ? doc.name : "New document"}</h1>
        </div>
        <ChatPanel
          ref={chat}
          messages={messages}
          onMessages={setMessages}
          values={v}
          today={today}
          documentId={documentId}
          onResult={onResult}
        />
      </aside>

      <section
        aria-label="Document preview"
        className={cn(
          "flex-1 px-4 py-5 sm:px-6 lg:block lg:h-full lg:min-h-0 lg:overflow-y-auto print:block print:h-auto print:overflow-visible print:p-0",
          tab === "document" ? "block" : "hidden",
        )}
      >
        {rendered ? (
          <div className="mx-auto max-w-3xl">
            <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
              {documentId !== null && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700" role="status">
                  <CloudCheck aria-hidden className="size-4" /> Saved to My documents
                </span>
              )}
              <div className="ml-auto flex gap-2">
                <Button variant="outline" size="sm" onClick={downloadMarkdown}>
                  <Download aria-hidden className="size-4" /> Download Markdown
                </Button>
                <Button size="sm" onClick={downloadPdf} loading={pdfBusy}>
                  {!pdfBusy && <Download aria-hidden className="size-4" />}
                  {pdfBusy ? "Generating PDF…" : "Download PDF"}
                </Button>
              </div>
            </div>
            {/* Kept out of the contract text; the downloads carry it as a header or quote. */}
            <Alert tone="warning" role="note" className="mb-4 print:hidden">
              {DRAFT_NOTICE}
            </Alert>
            <article
              data-testid="document-preview"
              className="legal-doc rounded-xl border border-zinc-200 bg-white px-6 py-8 shadow-sm sm:px-12 sm:py-12 print:rounded-none print:border-0 print:p-0 print:shadow-none"
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{rendered.markdown}</ReactMarkdown>
            </article>
          </div>
        ) : (
          <SupportedDocuments onPick={pick} />
        )}
      </section>
    </div>
  );
}
