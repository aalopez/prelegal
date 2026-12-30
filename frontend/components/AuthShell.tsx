import { Files, MessagesSquare, ShieldCheck } from "lucide-react";
import Logo from "@/components/Logo";

const points = [
  { icon: MessagesSquare, title: "Draft by conversation", text: "Describe the deal; the AI picks the right agreement and fills it in." },
  { icon: ShieldCheck, title: "Standard, trusted terms", text: "Built on Common Paper's widely used standard agreements." },
  { icon: Files, title: "Pick up where you left off", text: "Every draft is saved to your account as you go." },
];

/** Split-screen layout for the sign-in and sign-up pages. */
export default function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col">
        <div aria-hidden className="absolute -right-24 -top-24 size-96 rounded-full bg-primary/20 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 -left-16 size-96 rounded-full bg-secondary/30 blur-3xl" />
        <Logo inverted />
        <div className="relative my-auto max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">Legal agreements, drafted in minutes.</h2>
          <ul className="mt-10 space-y-6">
            {points.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-accent">
                  <Icon aria-hidden className="size-5" />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-zinc-300">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-zinc-400">Drafts are subject to legal review. Prelegal does not provide legal advice.</p>
      </aside>

      <main className="flex items-center justify-center bg-zinc-50 px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Logo className="mb-10 lg:hidden" />
          <h1 className="text-2xl font-semibold tracking-tight text-navy">{title}</h1>
          <p className="mt-1.5 mb-8 text-sm text-zinc-500">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
