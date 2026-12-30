import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Suspense } from "react";
import PageLoading from "@/components/PageLoading";
import Workspace from "@/components/Workspace";
import { templateFiles } from "@/lib/documents";

// Runs once at build time (static export); templates are baked into the HTML.
export default async function Home() {
  const dir = join(process.cwd(), "content");
  const files = templateFiles();
  const texts = await Promise.all(files.map((f) => readFile(join(dir, f), "utf8")));
  return (
    // useSearchParams (in Workspace) needs a Suspense boundary in a static export.
    <Suspense fallback={<PageLoading />}>
      <Workspace templates={Object.fromEntries(files.map((f, i) => [f, texts[i]]))} />
    </Suspense>
  );
}
