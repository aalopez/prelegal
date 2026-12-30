import { useId } from "react";
import { cn } from "@/lib/cn";

export const fieldClass = cn(
  "w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 shadow-sm",
  "placeholder:text-zinc-400 focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20",
);

type Props = React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };

/** A labelled text input with an optional hint below it. */
export default function Input({ label, hint, className, ...rest }: Props) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-navy">
        {label}
      </label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={cn(fieldClass, "h-10")} {...rest} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-zinc-500">
          {hint}
        </p>
      )}
    </div>
  );
}
