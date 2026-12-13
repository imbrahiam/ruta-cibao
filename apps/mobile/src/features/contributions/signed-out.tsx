import { type Href, router } from "expo-router";
import { StyleSheet } from "react-native";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { GroupHeader } from "@/ui/list";
import { Rise } from "@/ui/rise";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { Timeline } from "@/ui/timeline";
import { ContributeOptions } from "./contribute-options";

/**
 * Aportes before signing in, in the language of Consultas: one line of what
 * this is for, the path every contribution follows drawn as the same timeline
 * a case shows (sent, under review, answered), the three ways to contribute
 * as one group of rows, then the way in. A row starts its form right after
 * sign-in; the quiet button leads to what neighbours already sent, which is
 * public.
 */
export function SignedOutContributions({
  onPick,
}: {
  /** Starts a way to contribute (the caller asks for sign-in first). */
  onPick: (href: Href) => void;
}) {
  const t = useTranslations("contributions");
  return (
    <>
      <Rise style={styles.intro}>
        <Text variant="lead" tone="secondary">
          {t("signedOutLead")}
        </Text>
        <Timeline
          steps={[
            {
              key: "sent",
              icon: "send",
              label: t("signedOutStepSent"),
              state: "done",
            },
            {
              key: "review",
              icon: "shieldCheck",
              label: t("signedOutStepReview"),
              state: "current",
            },
            {
              key: "answer",
              icon: "landmark",
              label: t("signedOutStepAnswer"),
              state: "upcoming",
            },
          ]}
        />
      </Rise>

      <Rise order={1}>
        <GroupHeader title={t("signedOutWays")} />
        <ContributeOptions idPrefix="contributions" onPick={onPick} />
      </Rise>

      <Rise order={2} style={styles.actions}>
        <PillButton
          label={t("signIn")}
          icon="user"
          onPress={() => router.push("/sign-in")}
          testID="contributions-sign-in"
        />
        <PillButton
          kind="quiet"
          label={t("signedOutBrowse")}
          icon="messages"
          accessibilityHint={t("signedOutPublic")}
          onPress={() => router.navigate("/consultations")}
          testID="contributions-browse"
        />
      </Rise>
    </>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.lg },
  actions: { gap: space.sm, paddingTop: space.xl },
});
