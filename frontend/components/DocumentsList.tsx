"use client";

import { FilePlus, FileText, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import PageLoading from "@/components/PageLoading";
import Alert from "@/components/ui/Alert";
import Button, { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/api";
import { getDocument } from "@/lib/documents";
import { deleteSavedDocument, listSavedDocuments, type DocumentSummary } from "@/lib/savedDocuments";
import { useLoad } from "@/lib/useLoad";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/** The signed-in user's saved documents, most recently updated first. */
export default function DocumentsList() {
  const toast = useToast();
  const [load, setLoad] = useLoad("documents", listSavedDocuments);
  const heading = useRef<HTMLHeadingElement>(null);

  const remove = async (id: number) => {
    try {
      await deleteSavedDocument(id);
    } catch (err) {
      toast(errorMessage(err), "error");
      return false;
    }
    setLoad((l) => (l.status === "ready" ? { ...l, data: l.data.filter((d) => d.id !== id) } : l));
    toast("Document deleted.");
    heading.current?.focus(); // the row that had focus is gone
    return true;
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:overflow-y-auto">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-navy focus:outline-none">
            My documents
          </h1>
          <p className="mt-1 text-sm text-zinc-500">Every draft is saved as you chat. Open one to keep working on it.</p>
        </div>
        <ButtonLink href="/">
          <FilePlus aria-hidden className="size-4" /> New document
        </ButtonLink>
      </div>

      {load.status === "loading" && <PageLoading className="py-16" />}
      {load.status === "failed" && <Alert tone="error">{load.message}</Alert>}
      {load.status === "ready" && load.data.length === 0 && (
        <Card className="flex flex-col items-center px-6 py-16 text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <FileText aria-hidden className="size-6" />
          </span>
          <h2 className="font-semibold text-navy">No documents yet</h2>
          <p className="mt-1 max-w-sm text-sm text-zinc-500">
            Start a conversation with the assistant. Your draft is saved here as soon as you choose a document.
          </p>
          <ButtonLink href="/" className="mt-6">
            Draft your first document
          </ButtonLink>
        </Card>
      )}
      {load.status === "ready" && load.data.length > 0 && (
        <Card>
          <ul aria-label="Saved documents" className="divide-y divide-zinc-100">
            {load.data.map((d) => (
              <DocumentRow key={d.id} document={d} onDelete={remove} />
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function DocumentRow({ document: d, onDelete }: { document: DocumentSummary; onDelete: (id: number) => Promise<boolean> }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const trash = useRef<HTMLButtonElement>(null);

  const cancel = () => {
    setConfirming(false);
    requestAnimationFrame(() => trash.current?.focus()); // once the trash button is back
  };
  const confirm = async () => {
    setDeleting(true);
    const deleted = await onDelete(d.id);
    if (!deleted) {
      setDeleting(false);
      cancel();
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-4 px-4 py-4 sm:px-5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <FileText aria-hidden className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <Link href={`/?doc=${d.id}`} className="block truncate rounded font-medium text-zinc-900 hover:text-primary">
          {d.title}
        </Link>
        <p className="mt-0.5 text-xs text-zinc-500">
          {getDocument(d.documentType)?.name ?? d.documentType} · Updated{" "}
          <time dateTime={d.updatedAt}>{dateFormat.format(new Date(d.updatedAt))}</time>
        </p>
      </div>
      {confirming ? (
        <div className="flex items-center gap-2" role="group" aria-label={`Delete ${d.title}?`}>
          <span className="text-sm text-zinc-600" aria-live="polite">
            Delete this document?
          </span>
          {/* Focus moves here so keyboard users land on the safe choice. */}
          <Button size="sm" variant="ghost" onClick={cancel} autoFocus>
            Cancel
          </Button>
          <Button size="sm" variant="danger" loading={deleting} onClick={() => void confirm()}>
            Delete
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <ButtonLink href={`/?doc=${d.id}`} variant="outline" size="sm">
            Open
          </ButtonLink>
          <Button ref={trash} size="sm" variant="ghost" aria-label={`Delete ${d.title}`} onClick={() => setConfirming(true)}>
            <Trash2 aria-hidden className="size-4 text-zinc-500" />
          </Button>
        </div>
      )}
    </li>
  );
}
