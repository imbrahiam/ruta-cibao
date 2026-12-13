import type { ReputationOutput } from "@ruta/contracts";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { ActivityRow, GroupHeader, Row, RowGroup } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import { space } from "@/ui/theme";
import { JoinedPeople } from "./joined-people";
import { hostEarned } from "./use-reputation";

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
      <GroupHeader title={t("rewardsTitle")} first />
      <RowGroup>
        <Row
          title={t("inviteCard")}
          subtitle={t("invitePoints")}
          icon="userPlus"
          chip={{
            label: host ? t("hostEarned") : t("hostPending"),
            tone: host ? "success" : "neutral",
            icon: "verified",
          }}
          onPress={() => router.push("/account/invite")}
          testID="rewards-invite"
        />
        {!invite.invitedBy ? (
          <Row
            title={t("haveCode")}
            icon="ticket"
            onPress={() => router.push("/account/redeem")}
            testID="rewards-redeem"
          />
        ) : (
          <ActivityRow
            title={invite.invitedBy.name}
            meta={t("invitedBy")}
            leading={
              <PersonAvatar
                name={invite.invitedBy.name}
                image={invite.invitedBy.image}
                size={44}
              />
            }
          />
        )}
      </RowGroup>
      <JoinedPeople invite={invite} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
});
