import type { ReputationOutput } from "@ruta/contracts";
import { BadgeCheck, Calendar, MapPin } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { Icon } from "@/ui/icon";
import { PersonAvatar } from "@/ui/people";
import { PressableScale } from "@/ui/pressable";
import { RankEmblem } from "@/ui/reputation";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useReputationLabels } from "./use-reputation";

const BAND = 84;
const AVATAR = 92;

/** A small fact with its own glyph on a soft slab. */
function MetaTag({ icon, text }: { icon: typeof MapPin; text: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.tag, { backgroundColor: colors.paper2 }]}
      accessible
      accessibilityLabel={text}
    >
      <Icon as={icon} size={15} color="textTertiary" />
      <Text variant="label" tone="secondary" numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

/**
 * Who you are here: a pine band, your face with your rank's emblem pinned to
 * it, your name with the resident seal you can ask about, and your town and
 * time here as tags.
 */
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
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const ta = useTranslations("account");
  const format = useFormatter();
  const labels = useReputationLabels();
  return (
    <View>
      <View style={[styles.band, { backgroundColor: colors.brand }]} />
      <View
        style={[
          styles.avatar,
          { backgroundColor: colors.background, borderRadius: AVATAR },
        ]}
      >
        <PersonAvatar name={name} image={image} size={AVATAR} />
        {reputation ? (
          <View
            style={styles.emblem}
            accessible
            accessibilityLabel={labels.rank(reputation.rank)}
          >
            <RankEmblem rank={reputation.rank} size={32} ring />
          </View>
        ) : null}
      </View>
      <View style={styles.text}>
        <View style={styles.nameRow}>
          <Text variant="title" style={styles.name}>
            {name ?? ""}
          </Text>
          {residencyVerified ? (
            <PressableScale
              onPress={onExplainResident}
              haptic="light"
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={ta("residentVerified")}
              style={styles.seal}
            >
              <Icon as={BadgeCheck} size={22} color="accent" />
            </PressableScale>
          ) : null}
        </View>
        <View style={styles.tags}>
          {place ? <MetaTag icon={MapPin} text={place} /> : null}
          {reputation ? (
            <MetaTag
              icon={Calendar}
              text={t("memberSince", {
                date: format.dateTime(new Date(reputation.joinedAt), {
                  month: "short",
                  year: "numeric",
                }),
              })}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { height: BAND, borderRadius: radius.input, borderCurve: "continuous" },
  avatar: {
    position: "absolute",
    top: BAND - AVATAR / 2 + 4,
    left: 0,
    padding: 3,
  },
  emblem: { position: "absolute", right: 0, bottom: 0 },
  text: { paddingTop: AVATAR / 2 + 12, gap: space.sm },
  nameRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  name: { flexShrink: 1 },
  seal: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
  },
});
