import type { ReputationOutput } from "@ruta/contracts";
import { Pressable, StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { dateFact, Facts, townFact } from "@/ui/facts";
import { PersonAvatar } from "@/ui/people";
import { Skeleton } from "@/ui/states";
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
  onEdit,
}: {
  name: string | null;
  image: string | null;
  place: string | undefined;
  residencyVerified: boolean;
  reputation: ReputationOutput | undefined;
  onExplainResident: () => void;
  /** Shows the round pencil button at the avatar row's trailing edge. */
  onEdit?: () => void;
}) {
  const t = useTranslations("reputation");
  const ta = useTranslations("account");
  const format = useFormatter();
  return (
    <View style={styles.profile}>
      <View style={styles.avatarRow}>
        <PersonAvatar name={name} image={image} size={64} />
        {onEdit ? (
          <IconButton
            icon="pencil"
            label={ta("editProfile")}
            onPress={onEdit}
            testID="account-edit-profile"
          />
        ) : null}
      </View>
      <Text
        variant="headline"
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={styles.name}
      >
        {name ?? ta("profile")}
      </Text>
      {residencyVerified ? (
        <Pressable
          onPress={onExplainResident}
          accessibilityRole="button"
          accessibilityLabel={ta("residentVerified")}
        >
          <StatusTag
            icon="verified"
            tone="success"
            label={ta("residentVerified")}
          />
        </Pressable>
      ) : null}
      <Facts
        tone="secondary"
        facts={[
          place ? townFact(place) : null,
          reputation
            ? dateFact(
                t("memberSince", {
                  date: format.dateTime(new Date(reputation.joinedAt), {
                    month: "short",
                    year: "numeric",
                  }),
                }),
              )
            : null,
        ]}
      />
    </View>
  );
}

/** The hero's shape while the profile loads: face, name, a tag and the two facts. */
export function ProfileHeroSkeleton() {
  return (
    <View style={styles.profile}>
      <Skeleton width={64} height={64} rounded={32} />
      <Skeleton width="55%" height={34} />
      <Skeleton width={150} height={30} rounded={15} />
      <Skeleton width="70%" height={20} />
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { alignItems: "flex-start", gap: space.sm },
  avatarRow: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  name: { alignSelf: "stretch" },
});
