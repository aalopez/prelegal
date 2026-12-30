import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
import AuthShell from "@/components/AuthShell";

export const metadata: Metadata = { title: "Create an account · Prelegal" };

export default function SignupPage() {
  return (
    <AuthShell title="Create your account" subtitle="Start drafting agreements with an AI assistant.">
      <AuthForm mode="signup" />
    </AuthShell>
  );
}
