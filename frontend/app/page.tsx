import { readFile } from "node:fs/promises";
import { join } from "node:path";
import NdaCreator from "@/components/NdaCreator";

export default async function Home() {
  "use cache";
  const dir = join(process.cwd(), "content");
  const [cover, terms] = await Promise.all([
    readFile(join(dir, "Mutual-NDA-coverpage.md"), "utf8"),
    readFile(join(dir, "Mutual-NDA.md"), "utf8"),
  ]);
  return <NdaCreator coverTemplate={cover} termsTemplate={terms} />;
}
