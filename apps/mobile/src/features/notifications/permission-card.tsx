import * as Notifications from "expo-notifications";
import { useEffect, useState } from "react";
import {
  Platform,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { Rise } from "@/ui/rise";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import {
  hasAskedForPush,
  markAskedForPush,
  permissionGranted,
  registerPush,
} from "./push";

/**
 * Whether the person still has to decide: never answered this card, and the
 * system has not asked yet (iOS reports that as undetermined; Android only
 * says whether it may still ask).
 */
export async function promptDue(): Promise<boolean> {
  try {
    if (await hasAskedForPush()) return false;
    const permission = await Notifications.getPermissionsAsync();
    if (permissionGranted(permission)) return false;
    return Platform.OS === "ios"
      ? permission.status === "undetermined"
      : permission.canAskAgain;
  } catch {
    return false; // expected: unreadable permission state means no card.
  }
}

/**
 * The reason before the system prompt, shown in place at the moments an answer
 * can follow (a contribution or consultation was just sent): a bell, why it
 * matters, "Activar notificaciones" (which asks the system) and a quiet
 * "Ahora no". Either answer is kept, so the card never returns. Renders
 * nothing when signed out or when there is nothing left to decide.
 */
export function NotificationsPrompt({
  style,
}: {
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTranslations("onboarding");
  const { colors } = useTheme();
  const { signedIn } = useMe();
  const [due, setDue] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void promptDue().then((next) => {
      if (live) setDue(next);
    });
    return () => {
      live = false;
    };
  }, [signedIn]);

  if (!signedIn || !due) return null;

  const decide = async (enable: boolean) => {
    setBusy(true);
    await markAskedForPush().catch(() => undefined); // expected: without storage the card may return next time.
    if (enable) await registerPush(true);
    setDue(false);
  };

  return (
    <Animated.View exiting={FadeOut.duration(150)} style={style}>
      <Rise>
        <Card style={styles.card}>
          <View style={styles.lead}>
            <View style={[styles.tile, { backgroundColor: colors.brandSoft }]}>
              <Icon name="bell" size={24} color="accentInk" weight="semibold" />
            </View>
            <View style={styles.copy}>
              <Text variant="heading" accessibilityRole="header">
                {t("notificationsTitle")}
              </Text>
              <Text variant="body" tone="secondary">
                {t("notificationsBody")}
              </Text>
            </View>
          </View>
          <View style={styles.actions}>
            <PillButton
              label={t("enableNotifications")}
              icon="bell"
              compact
              fill={false}
              loading={busy}
              onPress={() => void decide(true)}
            />
            <PillButton
              label={t("notNow")}
              kind="quiet"
              compact
              fill={false}
              disabled={busy}
              onPress={() => void decide(false)}
            />
          </View>
        </Card>
      </Rise>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  lead: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  tile: {
    width: 48,
    height: 48,
    borderRadius: radius.field,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, gap: space.xs },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
