import { Image } from "expo-image";
import {
  CircleCheck,
  ClipboardCheck,
  EyeOff,
  FileCheck,
  Image as ImageIcon,
  type LucideIcon,
  MapPin,
  MessageSquare,
  Send,
  ShieldAlert,
  Store,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useAgo } from "@/i18n/ago";
import { API_ORIGIN } from "@/lib/config";
import { mediaUrl } from "@/lib/ids";
import { PillButton } from "@/ui/button";
import { Facts, timeFact, townFact } from "@/ui/facts";
import { PressableScale } from "@/ui/pressable";
import { SkeletonLine } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";
import {
  type Decision,
  type Queue,
  queues,
  type ReviewItem,
  reviewActions,
  reviewStatus,
} from "./review";

const queueIcons: Record<Queue, LucideIcon> = {
  places: MapPin,
  reports: ClipboardCheck,
  photos: ImageIcon,
  claims: Store,
  traffic: TriangleAlert,
  contentReports: ShieldAlert,
  consultations: MessageSquare,
};

const actionIcons: Record<Decision["label"] | "respond", LucideIcon> = {
  publish: FileCheck,
  reject: X,
  resolve: CircleCheck,
  dismiss: X,
  approve: CircleCheck,
  hide: EyeOff,
  remove: Trash2,
  removeTraffic: Trash2,
  publishText: FileCheck,
  hideText: EyeOff,
  hideCase: EyeOff,
  respond: Send,
};

export function ReviewCard({
  item,
  busy,
  disabled,
  onDecide,
  onOpenThread,
  onOpenPhoto,
}: {
  item: ReviewItem;
  busy: boolean;
  disabled: boolean;
  onDecide: (decision: Decision) => void;
  onOpenThread: (slug: string) => void;
  onOpenPhoto: (photos: string[], index: number) => void;
}) {
  const t = useTranslations("gestion");
  const tp = useTranslations("place");
  const { colors } = useTheme();
  const ago = useAgo();
  const queue = queues[item.queue];
  const status = reviewStatus(item);
  const photos = [...new Set(item.photos)];

  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.copy}>
        <View style={styles.metadata}>
          <Facts
            facts={[
              { text: t(`kind.${queue.label}`), icon: queueIcons[item.queue] },
              timeFact(ago(item.createdAt)),
            ]}
          />
          {status ? (
            <StatusTag label={t(`state.${status}`)} tone="warning" />
          ) : null}
        </View>
        <Text variant="title3" accessibilityRole="header">
          {item.title}
        </Text>
        {item.snippet ? <Text tone="secondary">{item.snippet}</Text> : null}
      </View>
      {photos.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.photos}
        >
          {photos.map((photo, index) => (
            <PressableScale
              key={photo}
              accessibilityRole="button"
              accessibilityLabel={tp("photoOpen")}
              onPress={() => onOpenPhoto(photos, index)}
            >
              <Image
                source={mediaUrl(photo, API_ORIGIN)}
                contentFit="cover"
                style={[styles.photo, { backgroundColor: colors.fill }]}
                accessible={false}
              />
            </PressableScale>
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.footer}>
        <Facts facts={[townFact(item.municipalityName)]} />
        <View style={styles.actions}>
          {reviewActions(item).map((action) => (
            <PillButton
              key={action.label}
              label={t(`action.${action.label}`)}
              icon={actionIcons[action.label]}
              kind={action.primary ? "ink" : "outline"}
              compact
              fill={false}
              loading={action.primary && busy}
              disabled={disabled || busy}
              onPress={() => {
                if ("slug" in action) onOpenThread(action.slug);
                else onDecide(action);
              }}
            />
          ))}
        </View>
      </View>
    </Card>
  );
}

export function ReviewSkeleton() {
  return (
    <Card style={styles.skeleton}>
      <View style={styles.metadata}>
        <SkeletonLine width={108} lineHeight={20} barHeight={12} />
        <SkeletonLine width={66} lineHeight={20} barHeight={12} />
      </View>
      <SkeletonLine width="78%" lineHeight={28} barHeight={17} />
      <SkeletonLine width="65%" lineHeight={24} />
      <View style={styles.metadata}>
        <SkeletonLine width={98} lineHeight={24} />
        <SkeletonLine width={80} lineHeight={44} barHeight={35} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: space.md, gap: space.sm, overflow: "hidden" },
  skeleton: { gap: space.sm },
  copy: { paddingHorizontal: space.md, gap: space.xs },
  metadata: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
  },
  photos: { paddingHorizontal: space.md, gap: space.sm },
  photo: { width: 168, height: 132 },
  footer: { paddingHorizontal: space.md, gap: space.xs },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: space.xs,
  },
});
