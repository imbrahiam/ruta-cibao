import type { Href } from "expo-router";
import type { IconName } from "@/ui/icon";
import type { BadgeTone } from "@/ui/tags";
import { PIN_TONES } from "@/ui/theme";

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

/** The statuses a consultation has, worded as in Consultas. */
export const CONSULTATION_STATUSES = [
  "open",
  "in_review",
  "answered",
  "resolved",
  "rejected",
] as const;

export type ContributeKind = "consultation" | "traffic" | "place";

/**
 * One colour per kind of contribution, wherever it appears (the contribute
 * sheet, the inline options in Aportes, the inbox glyphs): pine for a
 * consultation, caution ochre for the road, sky for a place.
 */
export const KIND_TONE: Record<ContributeKind, string> = {
  consultation: PIN_TONES.pine,
  traffic: PIN_TONES.caution,
  place: PIN_TONES.sky,
};

/**
 * Every way to contribute, in one order for the sheet and for Aportes:
 * adding a kind means adding a row here.
 */
export const CONTRIBUTE_OPTIONS: ReadonlyArray<{
  key: ContributeKind;
  title: "exampleCaseTitle" | "exampleTrafficTitle" | "examplePlaceTitle";
  body: "exampleCaseBody" | "exampleTrafficBody" | "examplePlaceBody";
  icon: IconName;
  href: Href;
}> = [
  {
    key: "consultation",
    title: "exampleCaseTitle",
    body: "exampleCaseBody",
    icon: "messageText",
    href: "/consultation/new",
  },
  {
    key: "traffic",
    title: "exampleTrafficTitle",
    body: "exampleTrafficBody",
    icon: "warning",
    href: "/contribute/traffic",
  },
  {
    key: "place",
    title: "examplePlaceTitle",
    body: "examplePlaceBody",
    icon: "pinPlus",
    href: "/contribute/place",
  },
];

/** Which kind a notice is about, from its message key, for its glyph's tone. */
export function noticeKind(messageKey: string): ContributeKind | null {
  const name = messageKey.replace(/^notifications\./, "");
  if (name.startsWith("consultation")) return "consultation";
  if (name.startsWith("traffic")) return "traffic";
  if (name.startsWith("place") || name.startsWith("businessClaim"))
    return "place";
  return null;
}

/** How a notice ended for the person, from its message key, for the badge on its corner. */
export type NoticeOutcome = "approved" | "rejected" | "answered";

const OUTCOMES: Record<string, NoticeOutcome> = {
  placeApproved: "approved",
  businessClaimApproved: "approved",
  consultationPublished: "approved",
  routePublished: "approved",
  placeRejected: "rejected",
  businessClaimRejected: "rejected",
  consultationHidden: "rejected",
  trafficRemoved: "rejected",
  trafficTextHidden: "rejected",
  contentRemoved: "rejected",
  routeRejected: "rejected",
  consultationAnswered: "answered",
};

export function noticeOutcome(messageKey: string): NoticeOutcome | null {
  return OUTCOMES[messageKey.replace(/^notifications\./, "")] ?? null;
}
