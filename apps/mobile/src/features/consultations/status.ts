import type { IconName } from "@/ui/icon";
import type { BadgeTone } from "@/ui/tags";

export type ConsultationStatus =
  | "open"
  | "in_review"
  | "answered"
  | "resolved"
  | "rejected";

/** Every status reads with an icon and a word, never by colour alone. */
export const STATUS_STYLE: Record<
  ConsultationStatus,
  { tone: BadgeTone; icon: IconName }
> = {
  open: { tone: "neutral", icon: "inbox" },
  in_review: { tone: "warning", icon: "eye" },
  answered: { tone: "success", icon: "chat" },
  resolved: { tone: "success", icon: "checkCircle" },
  rejected: { tone: "danger", icon: "closeCircle" },
};

export const STATUSES = Object.keys(STATUS_STYLE) as ConsultationStatus[];
