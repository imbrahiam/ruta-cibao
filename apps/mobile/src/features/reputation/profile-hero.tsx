import type { ReputationOutput } from "@ruta/contracts";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { PersonAvatar } from "@/ui/people";
import { IconButton } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";

export function ProfileHero({
  name,
  image,
  place,
  residencyVerified,
  reputation,
  onExplainResident,
}: {
  name: string | null;
  image: string | null;
  place: string | undefined;
  residencyVerified: boolean;
  reputation: ReputationOutput | undefined;
  onExplainResident: () => void;
}) {
  const t = useTranslations("reputation");
  const ta = useTranslations("account");
  const format = useFormatter();
  return (
    <View style={styles.profile}>
      <PersonAvatar name={name} image={image} size={64} />
      <View style={styles.nameRow}>
        <Text variant="headline" style={styles.name}>
          {name ?? ta("profile")}
        </Text>
        {residencyVerified ? (
          <IconButton
            icon="verified"
            variant="tinted"
            label={ta("residentVerified")}
            onPress={onExplainResident}
          />
        ) : null}
      </View>
      <View style={styles.tags}>
        {place ? <StatusTag icon="building" label={place} /> : null}
        {reputation ? (
          <StatusTag
            icon="calendar"
            label={t("memberSince", {
              date: format.dateTime(new Date(reputation.joinedAt), {
                month: "short",
                year: "numeric",
              }),
            })}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { alignItems: "flex-start", gap: space.sm },
  nameRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  name: { flexShrink: 1 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
