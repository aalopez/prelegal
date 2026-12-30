export default function AppFooter() {
  return (
    <footer className="shrink-0 border-t border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-500 print:hidden sm:px-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <p>Documents are drafts and are subject to legal review. Prelegal does not provide legal advice.</p>
        <p>
          Templates by{" "}
          <a href="https://commonpaper.com" className="underline hover:text-zinc-700" target="_blank" rel="noreferrer">
            Common Paper
          </a>
          , licensed CC BY 4.0.
        </p>
      </div>
    </footer>
  );
}
