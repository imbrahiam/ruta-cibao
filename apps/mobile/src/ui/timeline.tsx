import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useTranslations } from "use-intl";
import { Icon, type IconName } from "./icon";
import { Text } from "./text";
import { useTheme } from "./theme";

export type TimelineStep = {
  key: string;
  icon: IconName;
  label: string;
  state: "done" | "current" | "upcoming";
};

const DISC = 40;
const HALO = 4;
const LINE = 2;

/**
 * Steps in one row of equal columns: a disc each, joined by one connector
 * drawn behind all of them (accent up to the current step, then the line
 * colour), and the label centred under it. Done steps show a check, the
 * current one its own glyph with a soft halo, upcoming ones a quiet ring.
 */
export function Timeline({
  steps,
  style,
}: {
  steps: readonly TimelineStep[];
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTranslations("common");
  const { colors } = useTheme();
  const count = steps.length;
  if (count === 0) return null;
  const current = steps.findIndex((step) => step.state === "current");
  const reached =
    current === -1
      ? steps.filter((s) => s.state === "done").length - 1
      : current;
  // The connector runs from the first disc's centre to the last one's.
  const inset = `${100 / count / 2}%` as const;
  const doneShare = count > 1 ? Math.max(0, reached) / (count - 1) : 0;
  return (
    <View style={[styles.row, style]}>
      {count > 1 ? (
        <View
          pointerEvents="none"
          style={[
            styles.track,
            { left: inset, right: inset, backgroundColor: colors.line },
          ]}
        >
          <View
            style={{
              width: `${doneShare * 100}%`,
              height: LINE,
              backgroundColor: colors.accent,
            }}
          />
        </View>
      ) : null}
      {steps.map((step) => {
        const isCurrent = step.state === "current";
        const upcoming = step.state === "upcoming";
        return (
          <View
            key={step.key}
            style={styles.step}
            accessible
            accessibilityLabel={
              isCurrent ? `${step.label}, ${t("currentStep")}` : step.label
            }
          >
            <View
              style={[
                styles.halo,
                isCurrent && { backgroundColor: colors.brandSoft },
              ]}
            >
              <View
                style={[
                  styles.disc,
                  upcoming
                    ? {
                        backgroundColor: colors.page,
                        borderWidth: LINE,
                        borderColor: colors.line,
                      }
                    : { backgroundColor: colors.accent },
                ]}
              >
                <Icon
                  name={step.state === "done" ? "check" : step.icon}
                  size={20}
                  color={upcoming ? "textTertiary" : "onAccent"}
                  weight={upcoming ? "medium" : "semibold"}
                />
              </View>
            </View>
            <Text
              variant="label"
              align="center"
              numberOfLines={2}
              weight={isCurrent ? "600" : "400"}
              tone={isCurrent ? "primary" : "secondary"}
            >
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start" },
  /** One layer behind every disc, at their vertical centre. */
  track: {
    position: "absolute",
    top: HALO + DISC / 2 - LINE / 2,
    height: LINE,
  },
  step: { flex: 1, alignItems: "center", gap: 6, paddingHorizontal: 2 },
  halo: {
    width: DISC + HALO * 2,
    height: DISC + HALO * 2,
    borderRadius: (DISC + HALO * 2) / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
