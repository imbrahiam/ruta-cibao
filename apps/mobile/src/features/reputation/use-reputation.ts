import type { ReputationOutput } from "@ruta/contracts";
import { useQuery } from "@tanstack/react-query";
import {
  CircleCheck,
  Footprints,
  type LucideIcon,
  MapPin,
  MessageSquareText,
  Stamp,
  ThumbsUp,
  TriangleAlert,
  UserPlus,
} from "lucide-react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { orpc } from "@/lib/api";
import type { RankId } from "@/ui/reputation";

/** Points, rank, badges and invite for the signed-in person. */
export function useReputation() {
  const { signedIn } = useMe();
  return useQuery({ ...orpc.reputation.get.queryOptions(), enabled: signedIn });
}

export function useInvite() {
  const t = useTranslations("reputation");
  const { data: reputation } = useReputation();
  const message = reputation
    ? t("message", { code: reputation.invite.code, url: reputation.invite.url })
    : null;
  return { reputation, message };
}

export function rankIndex(reputation: ReputationOutput): number {
  return Math.max(
    0,
    reputation.ranks.findIndex((step) => step.id === reputation.rank),
  );
}

/** How far through the current rank, 0 to 1; 1 at the top. */
export function rankProgress(reputation: ReputationOutput): number {
  const step = reputation.ranks[rankIndex(reputation)];
  if (!step || step.max === null) return 1;
  const span = step.max - step.min;
  if (span <= 0) return 1;
  return Math.min(1, Math.max(0, (reputation.points - step.min) / span));
}

export function hostEarned(reputation: ReputationOutput): boolean {
  return reputation.badges.some((badge) => badge.id === "host" && badge.earned);
}

export const KIND_GLYPHS: Record<
  ReputationOutput["breakdown"][number]["kind"],
  LucideIcon
> = {
  place: MapPin,
  route: Footprints,
  consultation: MessageSquareText,
  traffic: TriangleAlert,
  confirmation: CircleCheck,
  stamp: Stamp,
  support: ThumbsUp,
  invite: UserPlus,
};

/** Each rank's own colour, as `RankEmblem` paints it. */
export const RANK_TINT: Record<RankId, string> = {
  vecino: "#C0623A",
  explorador: "#A9740F",
  guia: "#28594A",
  leyenda: "#6A4A9E",
};
