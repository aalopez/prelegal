"use client";

import { useAuth } from "@/lib/auth/AuthProvider";

export default function AppHeader() {
  const { user, logout } = useAuth();
  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b-4 border-accent bg-navy px-4 text-white print:hidden">
      <span className="font-semibold tracking-wide">Prelegal</span>
      <div className="flex items-center gap-3 text-sm">
        {user && <span className="text-zinc-200">{user.email}</span>}
        {/* RequireAuth redirects to /login/ once the session is cleared. */}
        <button onClick={logout} className="rounded border border-white/40 px-2.5 py-1 hover:bg-white/10">
          Log out
        </button>
      </div>
    </header>
  );
}
