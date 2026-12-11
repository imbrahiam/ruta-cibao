import type { IconName } from "@/ui/icon";
import type { BadgeTone } from "@/ui/tags";

type ContributionStatus =
  | "draft"
  | "pending"
  | "published"
  | "rejected"
  | "archived"
  | "resolved"
  | "dismissed"
  | "active"
  | "cleared"
  | "expired"
  | "removed"
  | "open"
  | "in_review"
  | "answered"
  | "approved";

/** Success, warning, danger or quiet, each with its own glyph as on native. */
export const STATUS: Record<
  ContributionStatus,
  { tone: BadgeTone; icon: IconName }
> = {
  published: { tone: "success", icon: "checkCircle" },
  resolved: { tone: "success", icon: "checkCircle" },
  approved: { tone: "success", icon: "checkCircle" },
  active: { tone: "success", icon: "checkCircle" },
  answered: { tone: "success", icon: "chat" },
  pending: { tone: "warning", icon: "eye" },
  in_review: { tone: "warning", icon: "eye" },
  draft: { tone: "warning", icon: "pencil" },
  rejected: { tone: "danger", icon: "closeCircle" },
  removed: { tone: "danger", icon: "closeCircle" },
  open: { tone: "neutral", icon: "inbox" },
  expired: { tone: "neutral", icon: "clock" },
  cleared: { tone: "neutral", icon: "clock" },
  archived: { tone: "neutral", icon: "clock" },
  dismissed: { tone: "neutral", icon: "clock" },
};
