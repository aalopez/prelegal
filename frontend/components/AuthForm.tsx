"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/types";

const modes = {
  login: {
    submit: "Sign in",
    busy: "Signing in…",
    password: { autoComplete: "current-password" },
    switch: { text: "New to Prelegal?", link: "Create an account", href: "/signup/" },
  },
  signup: {
    submit: "Create account",
    busy: "Creating account…",
    password: { autoComplete: "new-password", minLength: MIN_PASSWORD_LENGTH },
    switch: { text: "Already have an account?", link: "Sign in", href: "/login/" },
  },
} as const;

/** The sign-in and sign-up forms; both go to the app once signed in. */
export default function AuthForm({ mode }: { mode: keyof typeof modes }) {
  const m = modes[mode];
  const auth = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (auth.status === "authenticated") router.replace("/");
  }, [auth.status, router]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await (mode === "login" ? auth.login : auth.signup)(email, password); // status change triggers the redirect
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error && <Alert tone="error">{error}</Alert>}
      <Input label="Email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <Input
        label="Password"
        type="password"
        required
        {...m.password}
        hint={mode === "signup" ? `At least ${MIN_PASSWORD_LENGTH} characters.` : undefined}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Button type="submit" variant="submit" loading={busy} className="w-full">
        {busy ? m.busy : m.submit}
      </Button>
      <p className="text-center text-sm text-zinc-500">
        {m.switch.text}{" "}
        <Link href={m.switch.href} className="font-medium text-primary hover:underline">
          {m.switch.link}
        </Link>
      </p>
    </form>
  );
}
