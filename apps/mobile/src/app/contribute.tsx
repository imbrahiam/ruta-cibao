import { type Href, router } from "expo-router";
import {
  ChevronRight,
  type LucideIcon,
  MapPinPlus,
  MessageSquareText,
  TriangleAlert,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { GlyphDisc } from "@/ui/category-badge";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";

type Option = {
  key: "place" | "traffic" | "consultation";
  title: "exampleCaseTitle" | "exampleTrafficTitle" | "examplePlaceTitle";
  body: "exampleCaseBody" | "exampleTrafficBody" | "examplePlaceBody";
  icon: LucideIcon;
  /** The glyph's colour: brand for a case, warning for the road, sky for a place. */
  tone: "brand" | "warning" | "locate";
  href: Href;
};

/** Every way to contribute, in one list: adding a kind means adding a row. */
const OPTIONS: Option[] = [
  {
    key: "consultation",
    title: "exampleCaseTitle",
    body: "exampleCaseBody",
    icon: MessageSquareText,
    tone: "brand",
    href: "/consultation/new",
  },
  {
    key: "traffic",
    title: "exampleTrafficTitle",
    body: "exampleTrafficBody",
    icon: TriangleAlert,
    tone: "warning",
    href: "/contribute/traffic",
  },
  {
    key: "place",
    title: "examplePlaceTitle",
    body: "examplePlaceBody",
    icon: MapPinPlus,
    tone: "locate",
    href: "/contribute/place",
  },
];

export default function ContributeSheet() {
  const t = useTranslations("contribute");
  const tc = useTranslations("contributions");
  const { colors } = useTheme();
  const asMember = useMemberAction();
  return (
    <View style={[styles.sheet, { backgroundColor: colors.background }]}>
      <SheetHeader title={t("title")} lede={t("lede")} />
      <View style={styles.options}>
        {OPTIONS.map((option) => (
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
            style={[
              styles.option,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
            ]}
          >
            <GlyphDisc
              icon={option.icon}
              size={46}
              tint={option.tone === "brand" ? "brand" : "neutral"}
              tone={option.tone === "brand" ? undefined : colors[option.tone]}
            />
            <View style={styles.text}>
              <Text variant="headline">{tc(option.title)}</Text>
              <Text variant="subhead" tone="secondary">
                {tc(option.body)}
              </Text>
            </View>
            <Icon as={ChevronRight} size={18} color="textDisabled" />
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: space.md,
    paddingTop: space.lg,
    paddingBottom: space.xxl,
  },
  options: { gap: space.sm + 2, marginTop: space.lg },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 2,
    padding: space.md - 2,
    borderRadius: radius.card,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1, gap: 2 },
});
