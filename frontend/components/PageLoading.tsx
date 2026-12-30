import Spinner from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export default function PageLoading({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-1 items-center justify-center gap-2 text-sm text-zinc-500", className)} aria-busy="true">
      <Spinner className="size-5 text-primary" />
      Loading…
    </div>
  );
}
