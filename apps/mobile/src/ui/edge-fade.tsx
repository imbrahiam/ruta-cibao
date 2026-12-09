import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { space, withAlpha } from "./theme";

/**
 * A sideways row that runs past an edge fades into its background instead of
 * being cut by it. The fade is as wide as the row's own inset, so the first
 * item is whole at rest. `color` is a `#RRGGBB` string: the colour of what the row sits on (the
 * brand slab, the page).
 */
export function EdgeFadeRow({
  color,
  children,
  inset = space.gutter,
  gap = 6,
}: {
  color: string;
  children: ReactNode;
  inset?: number;
  gap?: number;
}) {
  const clear = withAlpha(color, 0);
  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        alwaysBounceHorizontal={false}
        contentContainerStyle={{ paddingHorizontal: inset, gap }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      <View
        pointerEvents="none"
        style={[
          styles.fade,
          styles.start,
          {
            width: inset,
            experimental_backgroundImage: `linear-gradient(90deg, ${color}, ${clear})`,
          },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.fade,
          styles.end,
          {
            width: inset,
            experimental_backgroundImage: `linear-gradient(270deg, ${color}, ${clear})`,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fade: { position: "absolute", top: 0, bottom: 0 },
  start: { left: 0 },
  end: { right: 0 },
});
