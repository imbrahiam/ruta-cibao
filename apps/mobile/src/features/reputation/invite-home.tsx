import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { Check, Copy, Share2, UserRoundPlus, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Platform, Share, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { FacePile } from "@/ui/people";
import { haptic, PressableScale } from "@/ui/pressable";
import { Skeleton } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { FaceRow } from "./rewards-section";
import { hostEarned, useReputation } from "./use-reputation";

/** The message sent with the link, in the catalogue's words. */
export function useInviteMessage(): string | null {
  const t = useTranslations("reputation");
  const { data } = useReputation();
  return data
    ? t("message", { code: data.invite.code, url: data.invite.url })
    : null;
}

/**
 * Inviting: the faces and the ask on top, sharing the link first (it opens
 * WhatsApp or whatever the person already uses), contacts as the second way,
 * and the code in one quiet row.
 */
export function InviteHome() {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const tc = useTranslations("common");
  const { data: reputation } = useReputation();
  const message = useInviteMessage();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    if (!reputation) return;
    await Clipboard.setStringAsync(reputation.invite.code);
    haptic("success");
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <View style={{ backgroundColor: colors.grouped }}>
      <View style={[styles.band, { backgroundColor: colors.brandSoft }]}>
        <FaceRow size={64} />
        <View style={styles.close}>
          <IconButton
            icon={X}
            label={tc("close")}
            onPress={() => router.back()}
            variant="glass"
            haptic="none"
          />
        </View>
      </View>
      <View style={styles.copy}>
        <Text variant="largeTitle" align="center">
          {t("inviteTitle")}
        </Text>
        <Text tone="secondary" align="center">
          {reputation && hostEarned(reputation)
            ? t("invitePoints")
            : t("inviteBody")}
        </Text>
      </View>
      {reputation && message ? (
        <View style={styles.actions}>
          <PillButton
            label={t("shareLink")}
            icon={Share2}
            onPress={() => void Share.share({ message })}
          />
          <PillButton
            label={t("chooseContacts")}
            icon={UserRoundPlus}
            kind="outline"
            onPress={() => router.push("/account/invite-contacts")}
          />
          <View style={[styles.code, { backgroundColor: colors.paper2 }]}>
            <View style={styles.codeText}>
              <Text variant="callout" tone="tertiary">
                {t("codeLabel")}
              </Text>
              <Text style={styles.codeValue} weight="600" tone="accent">
                {reputation.invite.code}
              </Text>
            </View>
            <View style={[styles.rule, { backgroundColor: colors.line }]} />
            <PressableScale
              onPress={() => void copy()}
              accessibilityRole="button"
              accessibilityLabel={copied ? t("codeCopied") : t("copyCode")}
              style={styles.copyButton}
            >
              <Icon as={copied ? Check : Copy} size={18} color="accent" />
              <Text variant="label" weight="600" tone="accent">
                {copied ? t("codeCopied") : t("copy")}
              </Text>
            </PressableScale>
          </View>
          <View style={styles.joined} accessible>
            {reputation.invite.joinedPeople.length > 0 ? (
              <FacePile people={reputation.invite.joinedPeople} size={24} />
            ) : null}
            <Text variant="callout" tone="tertiary" style={styles.joinedText}>
              {t("joined", { count: reputation.invite.joined })}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          <Skeleton height={52} rounded={radius.pill} />
          <Skeleton height={52} rounded={radius.pill} />
          <Skeleton height={64} rounded={radius.card} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    alignItems: "center",
    paddingTop: 34,
    paddingBottom: 26,
  },
  close: { position: "absolute", top: 12, right: 12 },
  copy: { gap: 10, paddingHorizontal: space.gutter, paddingTop: 20 },
  actions: {
    gap: 10,
    paddingHorizontal: space.gutter,
    paddingTop: 22,
    paddingBottom: space.xl,
  },
  code: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.card,
    borderCurve: "continuous",
    paddingLeft: 16,
    marginTop: 8,
  },
  codeText: { flex: 1, paddingVertical: 8, gap: 2 },
  codeValue: {
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: 2,
    fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }),
  },
  rule: { width: StyleSheet.hairlineWidth * 2, height: 34 },
  copyButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minWidth: 130,
    minHeight: 52,
    paddingHorizontal: 12,
  },
  joined: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingTop: 4,
  },
  joinedText: { flexShrink: 1 },
});
