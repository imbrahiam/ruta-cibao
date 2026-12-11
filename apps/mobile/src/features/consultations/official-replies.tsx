import { Landmark } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { GlyphDisc } from "@/ui/category-badge";
import { GroupHeader } from "@/ui/list";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { type ConsultationStatus, STATUS_STYLE } from "./status";

type Reply = {
  id: string;
  body: string;
  author: string | null;
  statusAfter: ConsultationStatus;
  createdAt: string;
};

/** What the ayuntamiento answered, one card per reply with the status it left the case in. */
export function OfficialReplies({
  replies,
}: {
  replies: ReadonlyArray<Reply>;
}) {
  const t = useTranslations("comments");
  const tn = useTranslations("consultations");
  const format = useFormatter();
  if (replies.length === 0) return null;
  return (
    <View style={styles.block}>
      <GroupHeader title={t("officialReplies")} first />
      {replies.map((reply) => {
        const after = STATUS_STYLE[reply.statusAfter];
        return (
          <Card key={reply.id} style={styles.card}>
            <View style={styles.head}>
              <GlyphDisc icon={Landmark} size={40} tint="brand" />
              <View style={styles.who}>
                <Text variant="bodyStrong">
                  {reply.author ?? t("officialBadge")}
                </Text>
                <Text variant="callout" tone="secondary">
                  {format.dateTime(new Date(reply.createdAt), "short")}
                </Text>
              </View>
            </View>
            <Text>{reply.body}</Text>
            <View style={styles.status}>
              <StatusTag
                label={tn(`statusLabel.${reply.statusAfter}`)}
                tone={after.tone}
                icon={after.icon}
              />
            </View>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
  status: { alignItems: "flex-start" },
  card: { gap: space.sm + 4 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  who: { flex: 1, gap: 2 },
});
