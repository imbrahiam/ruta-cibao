import { Stack } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { setAppearance } from "@/features/appearance/theme-store";
import { Icon, type IconName } from "@/ui/icon";
import { RadioMark, ROW_GAP, ROW_TILE } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import {
  type AppearanceChoice,
  metrics,
  palettes,
  radius,
  space,
  useAppearance,
  useTheme,
} from "@/ui/theme";

const CHOICES = [
  { id: "system", icon: "smartphone" },
  { id: "light", icon: "sun" },
  { id: "dark", icon: "moon" },
] as const satisfies ReadonlyArray<{ id: AppearanceChoice; icon: IconName }>;

export default function AppearanceScreen() {
  const t = useTranslations("appearance");
  const { colors, scheme } = useTheme();
  const selected = useAppearance();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={styles.content}
      testID="appearance-screen"
    >
      <Stack.Screen options={{ title: t("title") }} />
      <View accessibilityRole="radiogroup" style={styles.group}>
        {CHOICES.map(({ id, icon }) => {
          const checked = selected === id;
          const samples =
            id === "system" ? [palettes.light, palettes.dark] : [palettes[id]];
          return (
            <PressableScale
              key={id}
              testID={`appearance-${id}`}
              accessibilityLabel={t(id)}
              accessibilityHint={t(`${id}Body`)}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              haptic="selection"
              onPress={() => setAppearance(id)}
              style={[
                styles.choice,
                // The ring grows inward by 1 pt; the content stays where it was.
                checked ? styles.ring : styles.edge,
                {
                  backgroundColor: checked ? colors.brandSoft : colors.card,
                  borderColor: checked
                    ? colors.accentInk
                    : scheme === "light"
                      ? colors.line
                      : "transparent",
                },
              ]}
            >
              <View style={styles.copy}>
                <View style={[styles.tile, { backgroundColor: colors.paper3 }]}>
                  <Icon name={icon} size={20} weight="semibold" />
                </View>
                <View style={styles.label}>
                  <Text variant="bodyStrong">{t(id)}</Text>
                  <Text variant="callout" tone="secondary">
                    {t(`${id}Body`)}
                  </Text>
                </View>
                <RadioMark selected={checked} />
              </View>
              {/* A framed mini screen inside the card: in dark the dark
                  sample is nearly the card's own colour, so the frame's
                  edge is what shows where the screen is. */}
              <View
                style={[
                  styles.preview,
                  {
                    borderColor:
                      scheme === "dark" ? colors.fieldBorder : colors.line,
                  },
                ]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {samples.map((sample) => (
                  <View
                    key={sample.page}
                    style={[styles.sample, { backgroundColor: sample.page }]}
                  >
                    <View
                      style={[
                        styles.sampleTitle,
                        { backgroundColor: sample.text },
                      ]}
                    />
                    <View
                      style={[
                        styles.sampleCard,
                        { backgroundColor: sample.card },
                      ]}
                    >
                      <View
                        style={[
                          styles.sampleIcon,
                          { backgroundColor: sample.brandSoft },
                        ]}
                      />
                      <View
                        style={[
                          styles.sampleLine,
                          { backgroundColor: sample.textSecondary },
                        ]}
                      />
                    </View>
                    <View
                      style={[
                        styles.samplePill,
                        { backgroundColor: sample.primary },
                      ]}
                    />
                  </View>
                ))}
              </View>
            </PressableScale>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    paddingBottom: space.xxl,
  },
  group: { gap: space.md },
  choice: { borderRadius: radius.option, overflow: "hidden" },
  edge: { borderWidth: 1, padding: 1 },
  ring: { borderWidth: 2 },
  copy: {
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    padding: space.md - 2,
  },
  tile: {
    width: ROW_TILE,
    height: ROW_TILE,
    borderRadius: radius.field,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { flex: 1, gap: space.xxs },
  // The sample's drawing constants (a mini screen), not layout tokens.
  preview: {
    flexDirection: "row",
    minHeight: 84,
    marginHorizontal: space.md - 2,
    marginBottom: space.md - 2,
    borderRadius: radius.field,
    borderWidth: 1,
    overflow: "hidden",
  },
  sample: { flex: 1, gap: space.xs, padding: space.sm },
  sampleTitle: { width: "42%", height: 5, borderRadius: radius.pill },
  sampleCard: {
    minHeight: 24,
    borderRadius: radius.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    padding: space.xs,
  },
  sampleIcon: { width: 14, height: 14, borderRadius: radius.pill },
  sampleLine: { width: "48%", height: 4, borderRadius: radius.pill },
  samplePill: { width: "50%", height: 10, borderRadius: radius.pill },
});
