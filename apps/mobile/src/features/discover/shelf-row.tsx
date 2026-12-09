import { type ReactNode, useState } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { space, useTheme, withAlpha } from "@/ui/theme";

/**
 * A row of cards that snaps card by card. Its edges fade into the page only
 * on the side where more is hidden, so at rest the first card is whole.
 * The padding above and below leaves room for the cards' soft shadows.
 */
export function ShelfRow({
  itemWidth,
  gap = 12,
  children,
}: {
  itemWidth: number;
  gap?: number;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const [edges, setEdges] = useState({ start: false, end: true });

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const start = contentOffset.x > 1;
    const end =
      contentOffset.x + layoutMeasurement.width < contentSize.width - 1;
    setEdges((now) =>
      now.start === start && now.end === end ? now : { start, end },
    );
  };

  const solid = colors.background;
  const clear = withAlpha(solid, 0);
  return (
    <View style={styles.frame}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        alwaysBounceHorizontal={false}
        decelerationRate="fast"
        snapToInterval={itemWidth + gap}
        snapToAlignment="start"
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={[styles.content, { gap }]}
      >
        {children}
      </ScrollView>
      {edges.start ? (
        <View
          pointerEvents="none"
          style={[
            styles.fade,
            styles.startFade,
            {
              experimental_backgroundImage: `linear-gradient(90deg, ${solid}, ${clear})`,
            },
          ]}
        />
      ) : null}
      {edges.end ? (
        <View
          pointerEvents="none"
          style={[
            styles.fade,
            styles.endFade,
            {
              experimental_backgroundImage: `linear-gradient(270deg, ${solid}, ${clear})`,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { marginTop: -6, marginBottom: -18 },
  content: {
    paddingHorizontal: space.gutter,
    paddingTop: 6,
    paddingBottom: 18,
  },
  fade: { position: "absolute", top: 0, bottom: 0, width: space.gutter },
  startFade: { left: 0 },
  endFade: { right: 0 },
});
