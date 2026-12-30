import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";

const tones = {
  info: { box: "border-primary/30 bg-primary/5 text-zinc-800", icon: Info, iconClass: "text-primary" },
  warning: { box: "border-accent/50 bg-accent/10 text-zinc-800", icon: TriangleAlert, iconClass: "text-amber-600" },
  error: { box: "border-red-200 bg-red-50 text-red-800", icon: CircleAlert, iconClass: "text-red-600" },
};

/** A callout. Errors default to role="alert" so they are announced. */
export default function Alert({
  tone = "info",
  role,
  className,
  children,
}: {
  tone?: keyof typeof tones;
  role?: "alert" | "note" | "status";
  className?: string;
  children: React.ReactNode;
}) {
  const { box, icon: Icon, iconClass } = tones[tone];
  return (
    <div role={role ?? (tone === "error" ? "alert" : undefined)} className={cn("flex gap-3 rounded-lg border px-3.5 py-3 text-sm", box, className)}>
      <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", iconClass)} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
