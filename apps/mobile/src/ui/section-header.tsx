import { ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet } from "react-native";
import { Icon } from "./icon";
import { Text } from "./text";
import { space } from "./theme";

/**
 * A section's heading: bold, with a chevron when it leads somewhere. It sits
 * on the page gutter; `flush` drops the side padding inside a padded column.
 */
export function SectionHeader({
  title,
  onPress,
  flush = false,
  testID,
}: {
  title: string;
  onPress?: () => void;
  flush?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : "header"}
      accessibilityLabel={title}
      style={[styles.header, flush ? null : styles.inset]}
    >
      <Text variant="title" accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      {onPress ? (
        <Icon
          as={ChevronRight}
          size={18}
          color="textTertiary"
          strokeWidth={2.6}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 26,
    paddingBottom: 12,
  },
  inset: { paddingHorizontal: space.gutter },
});
