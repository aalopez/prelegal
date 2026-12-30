"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import PageLoading from "@/components/PageLoading";
import { useAuth } from "@/lib/auth/AuthProvider";

/** Client-side guard (static export has no server redirects); the API enforces sign-in itself. */
export default function RequireAuth({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "anonymous") router.replace("/login/");
  }, [status, router]);

  if (status !== "authenticated") return <PageLoading className="min-h-screen" />;
  return <>{children}</>;
}
