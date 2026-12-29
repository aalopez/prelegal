import type { Metadata } from "next";
import LoginForm from "@/components/LoginForm";

export const metadata: Metadata = { title: "Sign in · Prelegal" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-100 p-4">
      <div className="w-full max-w-sm rounded-lg border-t-4 border-accent bg-white p-8 shadow">
        <h1 className="text-2xl font-semibold text-navy">Prelegal</h1>
        <p className="mb-6 text-sm text-muted">Sign in to draft your legal documents.</p>
        <LoginForm />
      </div>
    </main>
  );
}
