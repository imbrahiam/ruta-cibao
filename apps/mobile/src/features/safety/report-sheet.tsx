import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import {
  ACTION_BAR_SPACE,
  ActionBar,
  ActionBarHeightProvider,
  FormMissingProvider,
  PillButton,
  useActionBarRest,
} from "@/ui/button";
import { Field } from "@/ui/field";
import { Icon, type IconName } from "@/ui/icon";
import { OptionRow, RowGroup } from "@/ui/list";
import { useScrollEdge } from "@/ui/scroll-edge";
import { SheetBody, SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { metrics, space, useTheme } from "@/ui/theme";

/** Letters a reason that needs details (a place's "Otro problema") asks for. */
const DETAILS_MIN = 10;
const DETAILS_MAX = 500;
/** The details start as one line and grow to this many, so the sheet fits its 0.75 detent. */
const DETAILS_LINES = 3;

export type ReportReason<R extends string> = {
  id: R;
  icon: IconName;
  label: string;
};

/**
 * The one report sheet, for a place and for someone's contribution alike: a
 * title, who reads the report, the reasons as option rows on one card, the
 * details as one line that grows to three, and one "Enviar reporte". The
 * details are optional and short, so closing never asks. The content pads
 * itself by the action bar's measured height, so the details always end
 * above it; while a reason or required details are missing, the bar says
 * which.
 */
export function ReportSheet<R extends string>({
  title,
  reasons,
  detailsRequiredFor,
  sending,
  error,
  onSubmit,
}: {
  title: string;
  reasons: readonly ReportReason<R>[];
  /** The reason that cannot go without details (at least 10 letters). */
  detailsRequiredFor?: R;
  sending: boolean;
  /** Why the last attempt failed, shown under the details. */
  error?: string | null;
  onSubmit: (report: { reason: R; details?: string }) => void;
}) {
  const t = useTranslations();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const edge = useScrollEdge();
  const barRest = useActionBarRest();
  const [bar, setBar] = useState(ACTION_BAR_SPACE + insets.bottom);
  const [reason, setReason] = useState<R | null>(null);
  const [details, setDetails] = useState("");
  const trimmed = details.trim();
  const detailsRequired = reason !== null && reason === detailsRequiredFor;
  const missing = [
    ...(reason === null ? [t("safety.report.missing.reason")] : []),
    ...(detailsRequired && trimmed.length < DETAILS_MIN
      ? [t("safety.report.missing.details")]
      : []),
  ];

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <View style={styles.header}>
        <SheetHeader
          title={title}
          lede={t("safety.report.lede")}
          scrolled={edge.scrolled}
          edgeColor={colors.page}
        />
      </View>
      <SheetBody>
        <KeyboardAwareScrollView
          // With the keyboard up the bar rides on it: the details keep their
          // typed line above the part of the bar that stands over the keyboard.
          bottomOffset={bar - barRest + space.md}
          onScroll={edge.onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: bar + space.md },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          <View style={styles.column}>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={t("safety.report.reasonLabel")}
            >
              <RowGroup>
                {reasons.map((item) => (
                  <OptionRow
                    key={item.id}
                    icon={item.icon}
                    label={item.label}
                    selected={reason === item.id}
                    onPress={() => setReason(item.id)}
                    testID={`report-reason-${item.id}`}
                  />
                ))}
              </RowGroup>
            </View>
            <Field
              label={
                detailsRequired
                  ? t("place.reportDetails")
                  : t("safety.report.detailsLabel")
              }
              helper={
                detailsRequired
                  ? t("place.reportDetailsRequired")
                  : t("safety.report.detailsHint")
              }
              value={details}
              onChangeText={setDetails}
              editable={!sending}
              multiline
              lines={DETAILS_LINES}
              maxLength={DETAILS_MAX}
            />
            {error ? (
              <View style={styles.error} accessibilityLiveRegion="assertive">
                <Icon name="alertCircle" size={18} color="dangerInk" />
                <Text variant="callout" tone="danger" style={styles.errorText}>
                  {error}
                </Text>
              </View>
            ) : null}
          </View>
        </KeyboardAwareScrollView>
        <ActionBarHeightProvider
          value={(height) =>
            setBar((now) => (Math.abs(now - height) < 0.5 ? now : height))
          }
        >
          <FormMissingProvider value={missing}>
            <ActionBar>
              <PillButton
                icon="flag"
                label={error ? t("common.retry") : t("safety.report.submit")}
                disabled={missing.length > 0}
                loading={sending}
                haptic="light"
                testID="report-submit"
                onPress={() => {
                  if (reason === null || missing.length > 0) return;
                  onSubmit({ reason, details: trimmed || undefined });
                }}
              />
            </ActionBar>
          </FormMissingProvider>
        </ActionBarHeightProvider>
      </SheetBody>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  /** Above the list, so the fade hanging under the header shows. */
  header: {
    zIndex: 1,
    paddingTop: space.lg,
    paddingHorizontal: space.gutter,
  },
  content: { paddingTop: space.md, paddingHorizontal: space.gutter },
  error: { flexDirection: "row", alignItems: "center", gap: space.sm },
  errorText: { flex: 1 },
  column: {
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
    gap: space.lg,
  },
});
