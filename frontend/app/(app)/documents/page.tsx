import type { Metadata } from "next";
import DocumentsList from "@/components/DocumentsList";

export const metadata: Metadata = { title: "My documents · Prelegal" };

export default function DocumentsPage() {
  return <DocumentsList />;
}
