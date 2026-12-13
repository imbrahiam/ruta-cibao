import * as Notifications from "expo-notifications";
import { useEffect, useState } from "react";
import { Platform, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { Rise } from "@/ui/rise";
import { Notice } from "@/ui/states";
import { timing } from "@/ui/theme";
import { useToast } from "@/ui/toast";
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
 * can follow (a contribution or consultation was just sent): the app's notice
 * with a bell, why it matters, "Activar notificaciones" (which asks the
 * system) and "Ahora no" as its close. Either answer is kept, so the card
 * never returns; a refusal or a failed registration says so once and points to
 * Ajustes. Renders nothing when signed out or when there is nothing left to
 * decide.
 */
export function NotificationsPrompt({
  style,
}: {
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTranslations("onboarding");
  const toast = useToast();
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
    if (enable) {
      const registered = await registerPush(true);
      // Saying no to the system's question is a choice, not our failure:
      // it gets where to change it, never "No pudimos activarlas".
      const declined =
        !registered &&
        (await Notifications.getPermissionsAsync()
          .then((permission) => permission.status === "denied")
          .catch(() => false));
      toast.show(
        registered
          ? { title: t("notificationsOn"), tone: "success" }
          : declined
            ? { title: t("notificationsDeclined"), tone: "info" }
            : { title: t("notificationsOff"), tone: "info" },
      );
    }
    setDue(false);
  };

  return (
    <Animated.View exiting={FadeOut.duration(timing.fast)} style={style}>
      <Rise>
        <Notice
          testID="notifications-prompt"
          icon="bell"
          title={t("notificationsTitle")}
          body={t("notificationsBody")}
          action={{
            label: t("enableNotifications"),
            icon: "bell",
            loading: busy,
            onPress: () => void decide(true),
            testID: "notifications-prompt-enable",
          }}
          onDismiss={busy ? undefined : () => void decide(false)}
          dismissLabel={t("notNow")}
        />
      </Rise>
    </Animated.View>
  );
}
