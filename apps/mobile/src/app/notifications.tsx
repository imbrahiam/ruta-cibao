import { router, Stack } from "expo-router";
import { useEffect } from "react";
import { Platform, ScrollView, StyleSheet } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { InboxList } from "@/features/contributions/inbox-list";
import { useMarkRead, useNotices } from "@/features/contributions/notices";
import { describeProblem } from "@/features/offline/transport";
import { haptic } from "@/ui/pressable";
import { StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

/**
 * Notificaciones: the ayuntamiento's answers and the review of what you sent,
 * pushed over the tabs from the bell in every header and from notification
 * taps (old `/contributions?section=inbox` links included). The system bar
 * carries the title and, while something is unread, "Marcar todo como leído".
 */
export default function NotificationsScreen() {
  const tn = useTranslations("notifications");
  const tc = useTranslations("contributions");
  const tCommon = useTranslations("common");
  const toast = useToast();
  const { colors } = useTheme();
  const { signedIn, isPending } = useMe();
  const notices = useNotices();
  const markRead = useMarkRead();
  const unread = notices.data?.unread ?? 0;
  const { refetch } = notices;

  // Opened from a tap on a notification: show what just arrived.
  useEffect(() => {
    if (signedIn) void refetch();
  }, [signedIn, refetch]);

  const markAll = () => {
    void haptic("light");
    // The unread count rolls back when it fails; say why instead of leaving it silent.
    markRead.mutate(
      {},
      {
        onError: async (caught) => {
          const copy = await describeProblem(caught);
          toast.show({
            title: tCommon(copy.title),
            body: tCommon(copy.body),
            tone: "error",
          });
        },
      },
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: tn("title"),
          headerRight:
            Platform.OS === "android" && unread > 0
              ? () => (
                  <IconButton
                    icon="checkDouble"
                    label={tn("markAllRead")}
                    onPress={markAll}
                  />
                )
              : undefined,
        }}
      />
      {Platform.OS === "ios" ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon="checklist.checked"
            accessibilityLabel={tn("markAllRead")}
            hidden={unread === 0}
            onPress={markAll}
          />
        </Stack.Toolbar>
      ) : null}
      {!isPending && !signedIn ? (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: colors.page }}
          contentContainerStyle={styles.signedOut}
        >
          <StateView
            icon="bell"
            title={tn("signedOutTitle")}
            body={tn("signedOutBody")}
            prominent
            action={{
              label: tc("signIn"),
              icon: "user",
              onPress: () => router.push("/sign-in"),
            }}
          />
        </ScrollView>
      ) : (
        <InboxList />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  signedOut: { flexGrow: 1 },
});
