import type { ContentTarget } from "@ruta/contracts";
import { useMutation } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Check, Flag } from "lucide-react-native";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { safetyErrorKey } from "@/features/safety/errors";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { ListSection } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { radius, space, TOUCH, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const REASONS = ["abuse", "personal_information", "unsafe", "other"] as const;
type Reason = (typeof REASONS)[number];

/** Why someone's contribution should be reviewed by their municipality's team. */
export default function ReportContentSheet() {
  const { kind, ref } = useLocalSearchParams<{
    kind: ContentTarget["kind"];
    ref: string;
  }>();
  const t = useTranslations("safety");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  // One id per opened sheet: a retry after a lost reply is the same report.
  const id = useMemo(() => requestId(), []);

  const report = useMutation(
    orpc.safety.report.mutationOptions({
      onSuccess: () => {
        toast.show({ title: t("report.sent"), body: t("report.sentHint") });
        router.back();
      },
    }),
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ sheetCornerRadius: radius.panel }} />
      <KeyboardAwareScrollView
        bottomOffset={ACTION_BAR_SPACE}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: ACTION_BAR_SPACE + insets.bottom },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <SheetHeader title={t("report.title")} lede={t("report.subtitle")} />
        <ListSection title={t("report.reasonLabel")}>
          {REASONS.map((item) => (
            <PressableScale
              key={item}
              onPress={() => setReason(item)}
              disabled={report.isPending}
              haptic="selection"
              scaleTo={0.985}
              accessibilityRole="radio"
              accessibilityState={{ checked: reason === item }}
              accessibilityLabel={t(`reasons.${item}`)}
              testID={`report-reason-${item}`}
              style={[
                styles.reason,
                reason === item && {
                  backgroundColor: colors.brandSoft,
                  borderColor: colors.accentInk,
                },
              ]}
            >
              <Text style={styles.flex}>{t(`reasons.${item}`)}</Text>
              {reason === item ? (
                <Icon as={Check} size={20} color="accentInk" />
              ) : null}
            </PressableScale>
          ))}
        </ListSection>
        <Field
          label={t("report.detailsLabel")}
          helper={t("report.detailsHint")}
          value={details}
          onChangeText={setDetails}
          editable={!report.isPending}
          multiline
          maxLength={500}
        />
        {report.isError ? (
          <Text tone="danger" accessibilityLiveRegion="assertive">
            {t(`errors.${safetyErrorKey(report.error)}`)}
          </Text>
        ) : null}
      </KeyboardAwareScrollView>
      <ActionBar>
        <PillButton
          icon={Flag}
          label={t("report.submit")}
          disabled={!reason || !kind || !ref}
          loading={report.isPending}
          testID="report-submit"
          onPress={() => {
            if (!reason || !kind || !ref) return;
            report.mutate({
              requestId: id,
              target: { kind, ref },
              reason,
              details: details.trim() || undefined,
            });
          }}
        />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space.gutter, paddingTop: space.lg, gap: space.lg },
  flex: { flex: 1 },
  reason: {
    minHeight: TOUCH + space.xs,
    margin: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    flexDirection: "row",
    gap: space.sm,
    alignItems: "center",
    borderRadius: radius.option,
    borderWidth: 2,
    borderColor: "transparent",
  },
});
