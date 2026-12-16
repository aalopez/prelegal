// Copies the Mutual NDA templates from the repo-root `templates/` dir (single
// source of truth) into `frontend/content/` so the app can read them.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "content");
mkdirSync(out, { recursive: true });
for (const f of ["Mutual-NDA-coverpage.md", "Mutual-NDA.md"]) {
  copyFileSync(join(root, "..", "templates", f), join(out, f));
}
