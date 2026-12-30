import { readFile } from "node:fs/promises";
import { join } from "node:path";
import DocumentCreator from "@/components/DocumentCreator";
import { templateFiles } from "@/lib/documents";

// Runs once at build time (static export); templates are baked into the HTML.
export default async function Home() {
  const dir = join(process.cwd(), "content");
  const files = templateFiles();
  const texts = await Promise.all(files.map((f) => readFile(join(dir, f), "utf8")));
  return <DocumentCreator templates={Object.fromEntries(files.map((f, i) => [f, texts[i]]))} />;
}
