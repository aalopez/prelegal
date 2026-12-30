// Copies the document registry (backend/app/documents.json, shared with the
// backend) and every template it references from the repo-root `templates/`
// dir (single source of truth) into `frontend/content/` so the app can read them.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "content");
const registryPath = join(root, "..", "backend", "app", "documents.json");
mkdirSync(out, { recursive: true });
copyFileSync(registryPath, join(out, "documents.json"));
const { documents } = JSON.parse(readFileSync(registryPath, "utf8"));
for (const f of new Set(documents.flatMap((d) => [d.cover, d.terms].filter(Boolean)))) {
  copyFileSync(join(root, "..", "templates", f), join(out, f));
}
