"use client";

import { ChevronDown, FilePlus, Files, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import Logo from "@/components/Logo";
import { useAuth } from "@/lib/auth/AuthProvider";
import { cn, FOCUS_RING } from "@/lib/cn";

// On the navy header the focus ring is yellow.
const FOCUS_RING_DARK = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const navItem = cn("inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors", FOCUS_RING_DARK);

export default function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const onDocuments = pathname?.startsWith("/documents");

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-white/10 bg-navy text-white shadow-sm print:hidden">
      <div className="flex h-14 items-center gap-2 px-4 sm:gap-4 sm:px-6">
        <Link href="/" aria-label="Prelegal home" className={cn("rounded-lg sm:mr-2", FOCUS_RING_DARK)}>
          <Logo inverted />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1">
          {/* A fresh `new` value remounts the creator even when it is already open. */}
          <button
            onClick={() => router.push(`/?new=${Date.now()}`)}
            className={cn(navItem, !onDocuments ? "bg-white/10 text-white" : "text-zinc-300 hover:bg-white/10 hover:text-white")}
          >
            <FilePlus aria-hidden className="size-4" />
            <span className="sr-only sm:not-sr-only">New document</span>
          </button>
          <Link
            href="/documents/"
            aria-current={onDocuments ? "page" : undefined}
            className={cn(navItem, onDocuments ? "bg-white/10 text-white" : "text-zinc-300 hover:bg-white/10 hover:text-white")}
          >
            <Files aria-hidden className="size-4" />
            <span className="sr-only sm:not-sr-only">My documents</span>
          </Link>
        </nav>
        <div className="ml-auto">
          <UserMenu />
        </div>
      </div>
      <div className="h-1 bg-accent" />
    </header>
  );
}

/** Account disclosure: a button that shows the signed-in email and Log out. */
function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!user) return null;
  return (
    <div
      ref={ref}
      className="relative"
      // Close when keyboard focus moves out of the menu.
      onBlur={(e) => !ref.current?.contains(e.relatedTarget as Node | null) && setOpen(false)}
    >
      <button
        ref={trigger}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Account menu"
        className={cn("flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm hover:bg-white/10", FOCUS_RING_DARK)}
      >
        <span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-primary font-semibold uppercase">
          {user.email[0]}
        </span>
        <span className="hidden max-w-48 truncate text-zinc-200 md:inline">{user.email}</span>
        <ChevronDown aria-hidden className="hidden size-4 text-zinc-300 sm:block" />
      </button>
      {open && (
        <div id={panelId} className="absolute right-0 mt-2 w-64 rounded-xl border border-zinc-200 bg-white p-1.5 text-zinc-800 shadow-lg">
          <div className="px-3 py-2">
            <p className="text-xs text-zinc-500">Signed in as</p>
            <p className="truncate text-sm font-medium">{user.email}</p>
          </div>
          <div className="my-1 h-px bg-zinc-100" />
          {/* RequireAuth redirects to /login/ once the session is cleared. */}
          <button
            onClick={() => void logout()}
            className={cn("flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-zinc-100", FOCUS_RING)}
          >
            <LogOut aria-hidden className="size-4 text-zinc-500" />
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
