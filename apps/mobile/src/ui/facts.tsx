import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./icon";
import { TEXT_TONE, Text, type TextTone } from "./text";
import type { TypeVariant } from "./theme";

export type Fact = { text: string; icon?: IconName };

/** A town: building. */
export const townFact = (name: string): Fact => ({
  text: name,
  icon: "building",
});
/** A relative or clock time: clock. */
export const timeFact = (text: string): Fact => ({ text, icon: "clock" });
/** A date: calendar. */
export const dateFact = (text: string): Fact => ({ text, icon: "calendar" });

/**
 * Facts side by side on one run. Space and each fact's own glyph set them
 * apart, never a dot. Wraps to a second line before it truncates a fact.
 */
export function Facts({
  facts,
  variant = "callout",
  tone = "tertiary",
}: {
  facts: ReadonlyArray<Fact | null | undefined | false>;
  variant?: TypeVariant;
  tone?: TextTone;
}) {
  const shown = facts.filter((fact): fact is Fact => !!fact && !!fact.text);
  if (shown.length === 0) return null;
  return (
    <View
      style={styles.run}
      accessible
      accessibilityLabel={shown.map((fact) => fact.text).join(", ")}
    >
      {shown.map((fact) => (
        <View key={`${fact.text}-${fact.icon ?? ""}`} style={styles.fact}>
          {fact.icon ? (
            <Icon name={fact.icon} size={14} color={TEXT_TONE[tone]} />
          ) : null}
          <Text
            variant={variant}
            tone={tone}
            numberOfLines={1}
            style={styles.text}
          >
            {fact.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  run: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 2 },
  fact: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  text: { flexShrink: 1 },
});
