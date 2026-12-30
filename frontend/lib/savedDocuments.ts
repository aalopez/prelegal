import { apiFetch } from "@/lib/api";
import type { ChatMessage } from "@/lib/chat";
import type { DocValues } from "@/lib/documents";

/** A document in the user's history (mirrors backend/app/api/documents.py). */
export interface DocumentSummary {
  id: number;
  title: string;
  documentType: string;
  createdAt: string; // ISO 8601
  updatedAt: string;
}

export interface SavedDocument extends DocumentSummary {
  values: DocValues;
  messages: ChatMessage[];
}

/** Most recently updated first. */
export async function listSavedDocuments(): Promise<DocumentSummary[]> {
  return (await apiFetch<{ documents: DocumentSummary[] }>("/api/documents")).documents;
}

export const getSavedDocument = (id: number) => apiFetch<SavedDocument>(`/api/documents/${id}`);

export const deleteSavedDocument = (id: number) => apiFetch<void>(`/api/documents/${id}`, { method: "DELETE" });
