import type { ReputationOutput } from "@ruta/contracts";
import { router } from "expo-router";
import {
  BadgeCheck,
  ChevronRight,
  Smile,
  Ticket,
  UserPlus,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { FacePile, PersonAvatar } from "@/ui/people";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { hostEarned } from "./use-reputation";

const FACE_TONES = ["#D97345", "#D6AD4A", "#28594A", "#5473B8"] as const;

/** The invite's illustration: four neighbours drawn in code, overlapping in a row. */
export function FaceRow({ size }: { size: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.faces}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {FACE_TONES.map((tone, index) => (
        <View
          key={tone}
          style={[
            styles.face,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: tone,
              borderColor: colors.background,
              borderWidth: Math.max(size * 0.06, 2),
              marginLeft: index === 0 ? 0 : -size * 0.28,
              zIndex: index,
              transform: [{ rotate: index % 2 === 0 ? "-4deg" : "4deg" }],
            },
          ]}
        >
          <Icon as={Smile} size={Math.round(size * 0.58)} color="#FFFFFFEB" />
        </View>
      ))}
    </View>
  );
}

export function JoinedPeople({
  invite,
  centered = false,
}: {
  invite: ReputationOutput["invite"];
  centered?: boolean;
}) {
  const t = useTranslations("reputation");
  const hasPeople = invite.joinedPeople.length > 0;
  if (!centered && !hasPeople) return null;
  return (
    <View style={[styles.joined, centered && styles.joinedCentered]} accessible>
      {hasPeople ? (
        <FacePile people={invite.joinedPeople} size={centered ? 24 : 26} />
      ) : null}
      <Text
        variant="callout"
        tone={centered ? "tertiary" : "secondary"}
        style={centered ? styles.joinedCenteredText : styles.joinedText}
      >
        {t("joined", { count: invite.joined })}
      </Text>
    </View>
  );
}

export function RewardsSection({
  reputation,
}: {
  reputation: ReputationOutput;
}) {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const host = hostEarned(reputation);
  const { invite } = reputation;
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {t("rewardsTitle")}
      </Text>

      <View style={styles.pitch}>
        <FaceRow size={34} />
        <View style={styles.pitchText}>
          <Text variant="heading">{t("inviteCard")}</Text>
          <Text variant="callout" weight="600" tone="accent">
            {t("invitePoints")}
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.host,
          { backgroundColor: host ? colors.brandSoft : colors.paper2 },
        ]}
        accessible
      >
        <Icon
          as={BadgeCheck}
          size={18}
          color={host ? "accent" : "textTertiary"}
        />
        <Text
          variant="callout"
          weight="600"
          tone={host ? "accent" : "secondary"}
        >
          {host ? t("hostEarned") : t("hostPending")}
        </Text>
      </View>

      <JoinedPeople invite={invite} />

      <PillButton
        label={t("inviteAction")}
        icon={UserPlus}
        onPress={() => router.push("/account/invite")}
      />

      {invite.invitedBy ? (
        <View style={styles.inviter} accessible>
          <PersonAvatar
            name={invite.invitedBy.name}
            image={invite.invitedBy.image}
            size={40}
          />
          <View style={styles.inviterText}>
            <Text variant="callout" tone="tertiary">
              {t("invitedBy")}
            </Text>
            <Text variant="bodyStrong">{invite.invitedBy.name}</Text>
          </View>
        </View>
      ) : (
        <PressableScale
          onPress={() => router.push("/account/redeem")}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel={t("haveCode")}
          style={[styles.redeem, { backgroundColor: colors.paper2 }]}
        >
          <View style={[styles.ticket, { backgroundColor: colors.paper3 }]}>
            <Icon as={Ticket} size={18} />
          </View>
          <Text variant="bodyStrong" style={styles.redeemText}>
            {t("haveCode")}
          </Text>
          <Icon as={ChevronRight} size={16} color="textDisabled" />
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  faces: { flexDirection: "row", alignItems: "center" },
  face: { alignItems: "center", justifyContent: "center" },
  pitch: { flexDirection: "row", alignItems: "center", gap: space.md - 2 },
  pitchText: { flex: 1, gap: 2 },
  host: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: space.sm,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
  },
  joined: { flexDirection: "row", alignItems: "center", gap: space.sm + 2 },
  joinedCentered: { justifyContent: "center", paddingTop: 4 },
  joinedCenteredText: { flexShrink: 1 },
  joinedText: { flex: 1 },
  inviter: { flexDirection: "row", alignItems: "center", gap: space.md - 4 },
  inviterText: { flex: 1, gap: 1 },
  redeem: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 4,
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  ticket: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  redeemText: { flex: 1 },
});
