# Prelegal – Mutual NDA Creator (PL-3)

Next.js prototype: fill in a form, see the Common Paper Mutual NDA update live, download it as Markdown or print/save as PDF.

```bash
npm install
npm run dev     # syncs ../templates -> content/, then starts dev server
npm test        # unit tests for template filling
npm run build
```

Templates are read from the repo-root `templates/` (copied to the git-ignored `content/` by `scripts/sync-templates.mjs`).
Template content is © Common Paper, CC BY 4.0.
