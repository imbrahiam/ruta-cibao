import { Image } from "expo-image";
import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  ClipboardCheck,
  Clock,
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
import { GlyphDisc } from "@/ui/category-badge";
import { ActivityRow } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { SkeletonLine } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";
import {
  type Decision,
  type Queue,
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
  expanded,
  onAttend,
  busy,
  disabled,
  onDecide,
  onOpenThread,
  onOpenPhoto,
}: {
  item: ReviewItem;
  expanded: boolean;
  onAttend: () => void;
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
  const tc = useTranslations("common");
  const status = reviewStatus(item);
  const photos = [...new Set(item.photos)];

  return (
    <View>
      <View style={styles.details}>
        <ActivityRow
          title={item.title}
          meta={item.municipalityName}
          leading={
            <GlyphDisc icon={queueIcons[item.queue]} tint="neutral" size={48} />
          }
          trailing={
            <PillButton
              label={expanded ? tc("close") : t("attend")}
              icon={expanded ? ChevronUp : ChevronDown}
              kind="quiet"
              compact
              fill={false}
              onPress={onAttend}
            />
          }
        />
        <View style={styles.metadata}>
          <StatusTag icon={Clock} label={ago(item.createdAt)} />
          {status ? (
            <StatusTag label={t(`state.${status}`)} tone="warning" />
          ) : null}
        </View>
      </View>
      {expanded ? (
        <View style={styles.expanded}>
          {item.snippet ? (
            <Text tone="secondary" style={styles.details}>
              {item.snippet}
            </Text>
          ) : null}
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
          <View style={styles.details}>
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
        </View>
      ) : null}
    </View>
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
  expanded: { gap: space.md, paddingTop: space.sm, paddingBottom: space.md },
  skeleton: { gap: space.sm },
  details: { paddingHorizontal: space.md, gap: space.xs },
  metadata: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    paddingBottom: space.sm,
    gap: space.xs,
  },
  photos: { gap: space.xs },
  photo: { width: 168, height: 132 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: space.xs,
  },
});
