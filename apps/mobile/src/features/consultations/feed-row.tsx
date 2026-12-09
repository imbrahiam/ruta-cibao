import { Image } from "expo-image";
import { router } from "expo-router";
import { Alert, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useAgo } from "@/i18n/ago";
import { API_ORIGIN } from "@/lib/config";
import { Facts, timeFact, townFact } from "@/ui/facts";
import { categoryIcon } from "@/ui/icon";
import { PersonAvatar } from "@/ui/people";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";
import type { FeedItem } from "./feed";
import { PostActions } from "./post-actions";
import { PublicProfileButton } from "./public-profile-button";
import { shareConsultation } from "./share";
import { STATUS_STYLE } from "./status";

type FeedRowProps = {
  item: FeedItem;
  /** Off while a status filter is on: every row has the same status. */
  showsStatus: boolean;
  onSupport: () => void;
  onOpenPhotos: (urls: string[], at: number) => void;
};

/** One case in the list: who, where, when, what, the first photo and the actions. */
export function FeedRow({
  item,
  showsStatus,
  onSupport,
  onOpenPhotos,
}: FeedRowProps) {
  const t = useTranslations("consultations");
  const ts = useTranslations("safety");
  const tc = useTranslations("common");
  const tt = useTranslations("traffic");
  const tp = useTranslations("place");
  const ago = useAgo();
  const { colors } = useTheme();
  const open = () => router.push(`/consultation/${item.slug}`);
  const photos = item.photos ?? [];
  const first = photos[0];

  const longPress = () =>
    Alert.alert(item.title, undefined, [
      { text: tc("share"), onPress: () => void shareConsultation(item.slug) },
      {
        text: ts("report.action"),
        onPress: () =>
          router.push({
            pathname: "/safety/report",
            params: { kind: "consultation", ref: item.slug },
          }),
      },
      { text: tc("cancel"), style: "cancel" },
    ]);

  return (
    <View style={styles.row}>
      <PublicProfileButton
        id={item.id}
        name={item.openedBy}
        image={item.openedByImage}
      >
        <PersonAvatar
          name={item.openedBy}
          image={item.openedByImage}
          size={40}
        />
      </PublicProfileButton>
      <View style={styles.column}>
        <PressableScale
          onPress={open}
          onLongPress={longPress}
          scaleTo={0.99}
          accessibilityRole="button"
          accessibilityLabel={`${item.title}. ${item.openedBy ?? tt("resident")}. ${t(`statusLabel.${item.status}`)}`}
          testID={`consultation-${item.slug}`}
          style={styles.text}
        >
          <Text variant="bodyStrong" numberOfLines={1}>
            {item.openedBy ?? tt("resident")}
          </Text>
          <Facts
            variant="caption"
            facts={[
              townFact(item.municipalityName),
              timeFact(ago(item.createdAt)),
            ]}
          />
          <Text style={styles.title}>{item.title}</Text>
          <Facts
            variant="caption"
            tone="secondary"
            facts={[
              {
                text: item.categoryName,
                icon: categoryIcon(item.categoryIcon),
              },
              showsStatus && {
                text: t(`statusLabel.${item.status}`),
                icon: STATUS_STYLE[item.status].icon,
              },
            ]}
          />
        </PressableScale>
        {first ? (
          <PressableScale
            onPress={() =>
              onOpenPhotos(
                photos.map((photo) => photo.url),
                0,
              )
            }
            scaleTo={0.99}
            accessibilityRole="imagebutton"
            accessibilityLabel={first.alt ?? tp("photoOpen")}
            style={[styles.photo, { backgroundColor: colors.paper3 }]}
          >
            <Image
              source={new URL(first.url, `${API_ORIGIN}/`).href}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              recyclingKey={first.url}
              transition={150}
              accessible={false}
            />
          </PressableScale>
        ) : null}
        <PostActions
          id={item.id}
          slug={item.slug}
          supported={item.supported}
          supportCount={item.supportCount}
          replies={item.responseCount}
          onSupport={onSupport}
          onReply={open}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: space.gutter,
    paddingTop: 14,
    paddingBottom: 6,
  },
  column: { flex: 1, gap: 4 },
  text: { gap: 5 },
  title: { paddingVertical: 2 },
  photo: {
    aspectRatio: 1.8,
    borderRadius: 12,
    borderCurve: "continuous",
    overflow: "hidden",
    marginTop: 4,
  },
});
