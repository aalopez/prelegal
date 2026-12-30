"use client";

import { useSearchParams } from "next/navigation";
import DocumentCreator from "@/components/DocumentCreator";
import PageLoading from "@/components/PageLoading";
import Alert from "@/components/ui/Alert";
import { ButtonLink } from "@/components/ui/Button";
import { getSavedDocument } from "@/lib/savedDocuments";
import { useLoad } from "@/lib/useLoad";

type Templates = Record<string, string>;

/**
 * Picks what the creator shows from the query string (static export has no
 * dynamic routes): `?doc=ID` reopens a saved document; otherwise a new one,
 * started fresh whenever `?new=` changes.
 */
export default function Workspace({ templates }: { templates: Templates }) {
  const params = useSearchParams();
  const doc = params.get("doc");
  if (doc === null) return <DocumentCreator key={`new-${params.get("new") ?? ""}`} templates={templates} />;
  if (!/^\d+$/.test(doc)) return <LoadFailed message="Document not found." />;
  return <SavedDocumentLoader key={doc} id={Number(doc)} templates={templates} />;
}

function SavedDocumentLoader({ id, templates }: { id: number; templates: Templates }) {
  const [load] = useLoad(id, () => getSavedDocument(id));
  if (load.status === "loading") return <PageLoading />;
  if (load.status === "failed") return <LoadFailed message={load.message} />;
  return <DocumentCreator templates={templates} initial={load.data} />;
}

function LoadFailed({ message }: { message: string }) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-16">
      <Alert tone="error">
        <p className="font-medium">We couldn&apos;t open this document.</p>
        <p className="mt-1">{message}</p>
      </Alert>
      <div className="mt-6 flex gap-3">
        <ButtonLink href="/documents/" variant="outline">
          My documents
        </ButtonLink>
        <ButtonLink href="/">New document</ButtonLink>
      </div>
    </div>
  );
}
