import { Stack } from "expo-router";
import { Check, Moon, Smartphone, Sun } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { setAppearance } from "@/features/appearance/theme-store";
import { Icon } from "@/ui/icon";
import { ListRow, ListSection } from "@/ui/list";
import { haptic } from "@/ui/pressable";
import { Text } from "@/ui/text";
import {
  type AppearanceChoice,
  radius,
  space,
  useAppearance,
  useTheme,
} from "@/ui/theme";

const CHOICES = [
  { id: "system", icon: Smartphone },
  { id: "light", icon: Sun },
  { id: "dark", icon: Moon },
] as const satisfies ReadonlyArray<{
  id: AppearanceChoice;
  icon: typeof Sun;
}>;

export default function AppearanceScreen() {
  const t = useTranslations("appearance");
  const { colors } = useTheme();
  const selected = useAppearance();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.grouped }}
      contentContainerStyle={styles.content}
      testID="appearance-screen"
    >
      <Stack.Screen
        options={{ title: t("title"), headerLargeTitleEnabled: false }}
      />
      <ListSection>
        {CHOICES.map(({ id, icon }) => (
          <ListRow
            key={id}
            testID={`appearance-${id}`}
            icon={icon}
            title={t(id)}
            subtitle={t(`${id}Body`)}
            selected={selected === id}
            onPress={() => {
              setAppearance(id);
              void haptic("selection");
            }}
            accessory={
              <View
                style={[
                  styles.check,
                  {
                    backgroundColor:
                      selected === id ? colors.accent : "transparent",
                    borderColor:
                      selected === id ? colors.accent : colors.textDisabled,
                  },
                ]}
              >
                {selected === id ? (
                  <Icon as={Check} size={14} color="onAccent" strokeWidth={3} />
                ) : null}
              </View>
            }
          />
        ))}
      </ListSection>
      <Text variant="callout" tone="tertiary" style={styles.footnote}>
        {t("systemFootnote")}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.md,
    gap: space.md,
    paddingBottom: space.xxl + space.xl,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  footnote: { paddingHorizontal: space.sm },
});
