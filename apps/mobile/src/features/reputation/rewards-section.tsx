import type { ReputationOutput } from "@ruta/contracts";
import { router } from "expo-router";
import { BadgeCheck, Ticket, UserPlus } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { ActivityRow, Row, RowGroup } from "@/ui/list";
import { FacePile, PersonAvatar } from "@/ui/people";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { hostEarned } from "./use-reputation";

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
  const t = useTranslations("reputation");
  const host = hostEarned(reputation);
  const { invite } = reputation;
  return (
    <View style={styles.section}>
      <Text variant="title" accessibilityRole="header">
        {t("rewardsTitle")}
      </Text>
      <RowGroup>
        <Row
          title={t("inviteCard")}
          subtitle={t("invitePoints")}
          icon={UserPlus}
          onPress={() => router.push("/account/invite")}
        />
        {!invite.invitedBy ? (
          <Row
            title={t("haveCode")}
            icon={Ticket}
            onPress={() => router.push("/account/redeem")}
          />
        ) : (
          <View style={styles.inviter}>
            <ActivityRow
              title={invite.invitedBy.name}
              meta={t("invitedBy")}
              leading={
                <PersonAvatar
                  name={invite.invitedBy.name}
                  image={invite.invitedBy.image}
                  size={40}
                />
              }
            />
          </View>
        )}
      </RowGroup>
      <View style={styles.host}>
        <StatusTag
          icon={BadgeCheck}
          tone={host ? "success" : "neutral"}
          label={host ? t("hostEarned") : t("hostPending")}
        />
      </View>

      <JoinedPeople invite={invite} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  host: { alignSelf: "flex-start" },
  inviter: { paddingHorizontal: space.md },
  joined: { flexDirection: "row", alignItems: "center", gap: space.sm },
  joinedCentered: { justifyContent: "center" },
  joinedCenteredText: { flexShrink: 1 },
  joinedText: { flex: 1 },
});
