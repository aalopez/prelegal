# Prelegal frontend

Next.js app, statically exported and served by the FastAPI backend (see the repo-root README).

```bash
npm install
npm run dev     # syncs ../templates -> content/, then starts dev server
npm test        # vitest (jsdom): template filling, auth, login, guard
npm run build   # static export to out/
```

- `app/(public)/` holds pages anyone can see (`/login/`); `app/(app)/` pages require sign-in (`RequireAuth` plus `AppHeader`).
- Auth goes through `lib/auth`: the `AuthClient` interface, the localStorage `mockAuthClient`, and the `AuthProvider`/`useAuth` context.
- Templates are read at build time from the repo-root `templates/`, copied to the git-ignored `content/` by `scripts/sync-templates.mjs`.

Template content is © Common Paper, CC BY 4.0.
