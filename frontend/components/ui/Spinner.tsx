import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/cn";

export default function Spinner({ className }: { className?: string }) {
  return <LoaderCircle aria-hidden className={cn("animate-spin", className)} />;
}
