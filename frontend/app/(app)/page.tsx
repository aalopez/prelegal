import { readFile } from "node:fs/promises";
import { join } from "node:path";
import NdaCreator from "@/components/NdaCreator";

// Runs once at build time (static export); templates are baked into the HTML.
export default async function Home() {
  const dir = join(process.cwd(), "content");
  const [cover, terms] = await Promise.all([
    readFile(join(dir, "Mutual-NDA-coverpage.md"), "utf8"),
    readFile(join(dir, "Mutual-NDA.md"), "utf8"),
  ]);
  return <NdaCreator coverTemplate={cover} termsTemplate={terms} />;
}
