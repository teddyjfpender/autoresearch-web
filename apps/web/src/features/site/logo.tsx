import { cn } from "@autoresearch/ui/lib/cn"

/** The "AF" monogram, in the same italic display face as the ".fun" of the wordmark. */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "font-display text-[1.75rem] leading-none tracking-[-0.04em] text-accent italic",
        className,
      )}
    >
      AF
    </span>
  )
}
