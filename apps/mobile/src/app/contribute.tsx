import { type Href, router } from "expo-router";
import {
  type LucideIcon,
  MapPinPlus,
  MessageSquareText,
  TriangleAlert,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { badgeColors, PIN_TONES, radius, space, useTheme } from "@/ui/theme";

type Option = {
  key: "place" | "traffic" | "consultation";
  title: "exampleCaseTitle" | "exampleTrafficTitle" | "examplePlaceTitle";
  body: "exampleCaseBody" | "exampleTrafficBody" | "examplePlaceBody";
  icon: LucideIcon;
  /** The tile's colour: pine for a case, ochre for the road, sky for a place. */
  tone: string;
  href: Href;
};

/** Every way to contribute, in one list: adding a kind means adding a row. */
const OPTIONS: Option[] = [
  {
    key: "consultation",
    title: "exampleCaseTitle",
    body: "exampleCaseBody",
    icon: MessageSquareText,
    tone: PIN_TONES.pine,
    href: "/consultation/new",
  },
  {
    key: "traffic",
    title: "exampleTrafficTitle",
    body: "exampleTrafficBody",
    icon: TriangleAlert,
    tone: PIN_TONES.ochre,
    href: "/contribute/traffic",
  },
  {
    key: "place",
    title: "examplePlaceTitle",
    body: "examplePlaceBody",
    icon: MapPinPlus,
    tone: PIN_TONES.sky,
    href: "/contribute/place",
  },
];

export default function ContributeSheet() {
  const t = useTranslations("contribute");
  const tc = useTranslations("contributions");
  const { colors, scheme } = useTheme();
  const asMember = useMemberAction();
  return (
    <View style={[styles.sheet, { backgroundColor: colors.background }]}>
      <SheetHeader title={t("title")} lede={t("lede")} />
      <View style={styles.options}>
        {OPTIONS.map((option) => {
          const look = badgeColors(option.tone, scheme);
          return (
            <PressableScale
              key={option.key}
              testID={`contribute-${option.key}`}
              onPress={() =>
                // Signed out, sign-in comes first and the chosen form follows it.
                asMember(() => {
                  router.back();
                  router.push(option.href);
                })
              }
              haptic="light"
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel={`${tc(option.title)}. ${tc(option.body)}`}
              style={[styles.option, { backgroundColor: colors.paper2 }]}
            >
              <View style={[styles.tile, { backgroundColor: look.wash }]}>
                <Icon
                  as={option.icon}
                  size={30}
                  color={look.ink}
                  strokeWidth={2}
                />
              </View>
              <View style={styles.text}>
                <Text variant="heading">{tc(option.title)}</Text>
                <Text variant="callout" tone="secondary">
                  {tc(option.body)}
                </Text>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: space.gutter,
    paddingTop: space.lg,
    paddingBottom: space.xxl,
  },
  options: { gap: space.sm + 4, marginTop: space.lg },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 96,
    padding: space.md,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  tile: {
    width: 64,
    height: 64,
    borderRadius: 20,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 2 },
});
