import { Landmark } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { GlyphDisc } from "@/ui/category-badge";
import { dateFact, Facts } from "@/ui/facts";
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
      <Text variant="title3" accessibilityRole="header">
        {t("officialReplies")}
      </Text>
      {replies.map((reply) => {
        const after = STATUS_STYLE[reply.statusAfter];
        return (
          <Card key={reply.id} style={styles.card}>
            <View style={styles.head}>
              <GlyphDisc icon={Landmark} size={40} tint="brand" />
              <View style={styles.who}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {reply.author ?? t("officialBadge")}
                </Text>
                <Facts
                  variant="callout"
                  facts={[
                    dateFact(
                      format.dateTime(new Date(reply.createdAt), "short"),
                    ),
                  ]}
                />
              </View>
              <StatusTag
                label={tn(`statusLabel.${reply.statusAfter}`)}
                tone={after.tone}
                icon={after.icon}
              />
            </View>
            <Text>{reply.body}</Text>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm + 4 },
  card: { gap: space.sm + 4 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  who: { flex: 1, gap: 2 },
});
