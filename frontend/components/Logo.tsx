import { Scale } from "lucide-react";
import { cn } from "@/lib/cn";

/** Brand mark and wordmark. `inverted` for dark backgrounds. */
export default function Logo({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-navy shadow-sm">
        <Scale aria-hidden className="size-4.5" strokeWidth={2.25} />
      </span>
      <span className={cn("text-lg font-semibold tracking-tight", inverted ? "text-white" : "text-navy")}>Prelegal</span>
    </span>
  );
}
