import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * `danger` is the one state in a pill: a failure or an urgent item has to be
 * seen. Every other state is plain words with the icon that means it, never a
 * pill and never a coloured dot.
 */
export type StatusTone = "neutral" | "danger";

/** A state as a word, with an icon that means the state. */
export function StatusIndicator({
  tone = "neutral",
  icon: Icon,
  children,
  className,
}: {
  tone?: StatusTone;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      data-slot="status-indicator"
      className={cn(
        "inline-flex h-6 w-fit shrink-0 items-center gap-1.5 text-[13px] leading-none font-medium whitespace-nowrap",
        tone === "danger"
          ? "rounded-full bg-destructive/10 px-2.5 text-destructive"
          : "text-muted-foreground",
        tone === "danger" && Icon && "pl-2",
        className,
      )}
    >
      {Icon ? <Icon aria-hidden="true" className="size-3.5 shrink-0" /> : null}
      {children}
    </span>
  );
}
