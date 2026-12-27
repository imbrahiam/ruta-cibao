import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Facts handed over in a fragment count one by one. */
function flatten(node: ReactNode): ReactNode[] {
  return Children.toArray(node).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? flatten(child.props.children)
      : [child],
  );
}

/**
 * Inline facts about a record, set apart by space alone. Never type a `·`,
 * `|` or `—` between values, and draw no dot either: give a fact an icon when
 * it needs telling apart (a pin for the town). Empty values are skipped.
 */
export function MetaList({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const items = flatten(children).filter((child) => child !== "");
  if (items.length === 0) return null;
  return (
    <ul
      data-slot="meta-list"
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground",
        className,
      )}
    >
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static facts, never reordered
        <li key={index} className="flex items-center">
          {item}
        </li>
      ))}
    </ul>
  );
}

/** A group of label/value rows for a record's aside or a block of detail. */
export function PropertyList({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <dl
      data-slot="property-list"
      className={cn("flex flex-col gap-3", className)}
    >
      {children}
    </dl>
  );
}

/** One fact. Renders nothing when there is no value: quiet empties. */
export function PropertyRow({
  label,
  children,
  className,
}: {
  label: string;
  children?: ReactNode;
  className?: string;
}) {
  if (children === null || children === undefined || children === false)
    return null;
  if (children === "") return null;
  return (
    <div
      data-slot="property-row"
      className={cn("flex flex-col gap-1", className)}
    >
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
    </div>
  );
}
