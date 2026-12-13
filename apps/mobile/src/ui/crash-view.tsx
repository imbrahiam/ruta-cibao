import es from "@ruta/shared/messages/es.json";
import { isLoaded } from "expo-font";
import { router } from "expo-router";
import { useEffect } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { reportError } from "@/lib/report-error";
import { PillButton } from "./button";
import { Icon } from "./icon";
import { iconFonts } from "./icon-fonts";
import { NavButton } from "./surfaces";
import { Text } from "./text";
import { palettes, space } from "./theme";

/**
 * Whether a glyph can draw: SF Symbols always can; on Android the symbol font
 * loads before the first screen, but a failed load must not paint an empty box.
 */
function glyphReady() {
  return (
    Platform.OS === "ios" ||
    (iconFonts !== null && isLoaded(iconFonts.semibold.outline.name))
  );
}

/**
 * "Volver al inicio" from the root's crash view: the root navigator is gone,
 * so it cannot navigate. The flag survives the retry; the remounted root
 * layout draws no screen while it is set, goes to the map, then clears it.
 */
let homeAfterCrash = false;

/** Whether the root layout remounts to leave a crash for the map. */
export function crashHomePending(): boolean {
  return homeAfterCrash;
}

/** The map is in front again (or the wait ran out): screens draw as usual. */
export function settleCrashHome() {
  homeAfterCrash = false;
}

/**
 * What a route's `ErrorBoundary` shows when a render fails: a danger tile, a
 * title and a body that never blame the phone (a crash is ours), "Volver al
 * inicio" first and a quiet "Reintentar". Follows the system scheme and puts
 * the failure in the server log.
 *
 * The root's boundary renders above the providers, so the copy comes straight
 * from the catalogue and nothing here may need a provider. `onClose` adds the
 * sheet's close (a modal stack's boundary). At the root, going home sets
 * `crashHomePending` and retries; a nested boundary's navigator is alive, so
 * it navigates first.
 */
export function CrashView({
  error,
  retry,
  scope,
  onClose,
}: {
  error: Error;
  retry: () => Promise<void> | void;
  /** Where it failed, for the server log. */
  scope: string;
  onClose?: () => void;
}) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const colors = palettes[scheme];
  const insets = useSafeAreaInsets();

  useEffect(() => {
    reportError(error, scope);
  }, [error, scope]);

  const goHome = () => {
    if (scope === "root") homeAfterCrash = true;
    else router.replace("/");
    void retry();
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.page }]}>
      {onClose ? (
        <View style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
          <NavButton icon="close" label={es.common.close} onPress={onClose} />
        </View>
      ) : null}
      {/* Scrolls, so at the largest text size the actions stay reachable. */}
      <ScrollView contentContainerStyle={styles.state}>
        {glyphReady() ? (
          <View style={[styles.tile, { backgroundColor: colors.dangerSoft }]}>
            <Icon
              name="alertCircle"
              size={28}
              color={colors.dangerInk}
              weight="semibold"
            />
          </View>
        ) : null}
        <View style={styles.copy}>
          <Text variant="title3" align="center" accessibilityRole="header">
            {es.common.crashTitle}
          </Text>
          <Text tone="secondary" align="center">
            {es.common.crashBody}
          </Text>
        </View>
        <View style={styles.actions}>
          <PillButton
            label={es.common.goHome}
            onPress={goHome}
            testID="crash-home"
          />
          <PillButton
            label={es.common.retry}
            kind="quiet"
            testID="crash-retry"
            onPress={() => void retry()}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: space.gutter,
  },
  state: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.xl,
    gap: 14,
  },
  tile: {
    width: 64,
    height: 64,
    borderRadius: 20,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { gap: 6, alignItems: "center", maxWidth: 320 },
  actions: { width: "100%", maxWidth: 300, marginTop: 6, gap: space.sm },
});
