import { Stack } from "expo-router";
import { Check, Moon, Smartphone, Sun } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { setAppearance } from "@/features/appearance/theme-store";
import { Icon } from "@/ui/icon";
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
  { id: "system", icon: Smartphone },
  { id: "light", icon: Sun },
  { id: "dark", icon: Moon },
] as const satisfies ReadonlyArray<{ id: AppearanceChoice; icon: typeof Sun }>;

export default function AppearanceScreen() {
  const t = useTranslations("appearance");
  const { colors } = useTheme();
  const selected = useAppearance();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={styles.content}
      testID="appearance-screen"
    >
      <Stack.Screen options={{ title: t("title") }} />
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
              {
                backgroundColor: colors.card,
                borderColor: checked ? colors.accentInk : colors.line,
              },
            ]}
          >
            <View style={styles.copy}>
              <Icon as={icon} size={20} />
              <View style={styles.label}>
                <Text variant="bodyStrong">{t(id)}</Text>
                <Text variant="callout" tone="secondary">
                  {t(`${id}Body`)}
                </Text>
              </View>
              <View
                style={[
                  styles.radio,
                  {
                    borderColor: checked
                      ? colors.accentInk
                      : colors.textDisabled,
                    backgroundColor: checked ? colors.primary : colors.card,
                  },
                ]}
              >
                {checked ? (
                  <Icon
                    as={Check}
                    size={14}
                    color="onPrimary"
                    strokeWidth={3}
                  />
                ) : null}
              </View>
            </View>
            <View
              style={styles.preview}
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
    gap: space.md,
  },
  choice: { borderRadius: radius.option, borderWidth: 2, overflow: "hidden" },
  copy: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    padding: space.md,
  },
  label: { flex: 1, gap: space.xxs },
  radio: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  preview: { flexDirection: "row", minHeight: 84 },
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
