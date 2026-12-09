import {
  CircleCheck,
  CircleX,
  Clock,
  Eye,
  Inbox,
  type LucideIcon,
  MessageCircle,
  Pencil,
} from "lucide-react-native";
import type { BadgeTone } from "@/ui/tags";

export type ContributionStatus =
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
  { tone: BadgeTone; icon: LucideIcon }
> = {
  published: { tone: "success", icon: CircleCheck },
  resolved: { tone: "success", icon: CircleCheck },
  approved: { tone: "success", icon: CircleCheck },
  active: { tone: "success", icon: CircleCheck },
  answered: { tone: "success", icon: MessageCircle },
  pending: { tone: "warning", icon: Eye },
  in_review: { tone: "warning", icon: Eye },
  draft: { tone: "warning", icon: Pencil },
  rejected: { tone: "danger", icon: CircleX },
  removed: { tone: "danger", icon: CircleX },
  open: { tone: "neutral", icon: Inbox },
  expired: { tone: "neutral", icon: Clock },
  cleared: { tone: "neutral", icon: Clock },
  archived: { tone: "neutral", icon: Clock },
  dismissed: { tone: "neutral", icon: Clock },
};
