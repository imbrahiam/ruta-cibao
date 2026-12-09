import { Calendar, Clock, type LucideIcon, MapPin } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { Icon } from "./icon";
import { Text, type TextTone } from "./text";
import type { TypeVariant } from "./theme";

export type Fact = { text: string; icon?: LucideIcon };

/** A town: pin. */
export const townFact = (name: string): Fact => ({ text: name, icon: MapPin });
/** A relative or clock time: clock. */
export const timeFact = (text: string): Fact => ({ text, icon: Clock });
/** A date: calendar. */
export const dateFact = (text: string): Fact => ({ text, icon: Calendar });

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
        <View
          key={`${fact.text}-${fact.icon?.displayName ?? ""}`}
          style={styles.fact}
        >
          {fact.icon ? (
            <Icon as={fact.icon} size={14} color="textTertiary" />
          ) : null}
          <Text variant={variant} tone={tone} numberOfLines={1}>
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
});
