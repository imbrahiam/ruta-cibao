import type { ReputationOutput } from "@ruta/contracts";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { FacePile } from "@/ui/people";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";

/** The faces of the people who joined with this person's code, and how many. */
export function JoinedPeople({
  invite,
  showEmpty = false,
}: {
  invite: ReputationOutput["invite"];
  /** Still say "nobody yet" when no one has joined (the invite sheet). */
  showEmpty?: boolean;
}) {
  const t = useTranslations("reputation");
  const hasPeople = invite.joinedPeople.length > 0;
  if (!hasPeople && !showEmpty) return null;
  return (
    <View style={styles.joined} accessible>
      {hasPeople ? <FacePile people={invite.joinedPeople} size={26} /> : null}
      <Text variant="callout" tone="secondary" style={styles.text}>
        {t("joined", { count: invite.joined })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  joined: { flexDirection: "row", alignItems: "center", gap: space.sm },
  text: { flex: 1 },
});
