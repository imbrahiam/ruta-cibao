import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/lib/web/cx";

export type StatusTone = "neutral" | "success" | "warning" | "danger";

/**
 * A state in words, led by an icon. The icon carries the colour and the words
 * stay in ink, so the state never rests on colour alone and needs no pill.
 */
export function Status({
  icon: Icon,
  tone = "neutral",
  className,
  children,
}: {
  icon: LucideIcon;
  tone?: StatusTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 text-[15px] font-medium text-ink",
        className,
      )}
    >
      <Icon
        aria-hidden
        className={cx(
          "size-[18px] shrink-0",
          tone === "neutral" && "text-ink-2",
          tone === "success" &&
            "text-[color-mix(in_srgb,var(--success)_80%,var(--ink))]",
          tone === "warning" &&
            "text-[color-mix(in_srgb,var(--warning)_75%,var(--ink))]",
          tone === "danger" && "text-danger-ink",
        )}
      />
      {children}
    </span>
  );
}
