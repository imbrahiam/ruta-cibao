import type { LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { GlyphDisc } from "@/ui/category-badge";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";

/** A section's title: its glyph on a soft disc in its colour, then the title. */
export function SectionTitle({
  title,
  icon,
  tone,
}: {
  title: string;
  icon?: LucideIcon;
  /** The section's colour as a hex; it folds onto the pin tones. */
  tone?: string;
}) {
  return (
    <View style={styles.row}>
      {icon ? <GlyphDisc icon={icon} size={40} tone={tone} /> : null}
      <Text
        variant="title"
        accessibilityRole="header"
        numberOfLines={1}
        style={styles.title}
      >
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: space.gutter,
  },
  title: { flexShrink: 1 },
});
