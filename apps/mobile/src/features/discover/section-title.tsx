import type { LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { GlyphDisc } from "@/ui/category-badge";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";

/** A section's title: its glyph on a soft disc in its colour, the title, and a line on what is in it. */
export function SectionTitle({
  title,
  icon,
  tone,
  subtitle,
}: {
  title: string;
  icon?: LucideIcon;
  /** The section's colour as a hex; it folds onto the pin tones. */
  tone?: string;
  subtitle?: string;
}) {
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        {icon ? <GlyphDisc icon={icon} size={32} tone={tone} /> : null}
        <Text
          variant="title"
          accessibilityRole="header"
          numberOfLines={1}
          style={styles.title}
        >
          {title}
        </Text>
      </View>
      {subtitle ? (
        <Text variant="callout" tone="tertiary">
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 3, paddingHorizontal: space.gutter },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flexShrink: 1 },
});
