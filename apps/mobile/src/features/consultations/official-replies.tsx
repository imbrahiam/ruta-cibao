import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { GlyphDisc } from "@/ui/category-badge";
import { GroupHeader } from "@/ui/list";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";

type Reply = {
  id: string;
  body: string;
  author: string | null;
  createdAt: string;
};

/** What the ayuntamiento answered, one card per reply. The timeline above is the one place that shows status. */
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
      <GroupHeader title={tn("timeline")} first />
      {replies.map((reply) => (
        <Card key={reply.id} style={styles.card}>
          <View style={styles.head}>
            <GlyphDisc icon="landmark" size={40} tint="brand" />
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
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
  card: { gap: space.sm + 4 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  who: { flex: 1, gap: 2 },
});
