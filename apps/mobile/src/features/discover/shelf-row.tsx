import { type ReactNode, useState } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { EdgeFades } from "@/ui/edge-fade";
import { space, useTheme } from "@/ui/theme";

/**
 * A row of cards that snaps card by card. Its edges fade into the page only
 * on the side where more is hidden, so at rest the first card is whole.
 * The padding above and below leaves room for the cards' soft shadows.
 * With `scroll` off the cards share the row as they are sized (one full
 * width, two halves), without a scroll view.
 */
export function ShelfRow({
  itemWidth,
  gap = SHELF_GAP,
  scroll = true,
  children,
}: {
  itemWidth: number;
  gap?: number;
  scroll?: boolean;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const [edges, setEdges] = useState({ start: false, end: true });

  if (!scroll) {
    return (
      <View style={styles.frame}>
        <View style={[styles.content, styles.still, { gap }]}>{children}</View>
      </View>
    );
  }

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const start = contentOffset.x > 1;
    const end =
      contentOffset.x + layoutMeasurement.width < contentSize.width - 1;
    setEdges((now) =>
      now.start === start && now.end === end ? now : { start, end },
    );
  };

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
        scrollEventThrottle={16}
        contentContainerStyle={[styles.content, { gap }]}
      >
        {children}
      </ScrollView>
      <EdgeFades color={colors.page} width={space.gutter} {...edges} />
    </View>
  );
}

/** The space between cards on a shelf. */
export const SHELF_GAP = space.md;

/**
 * Room a card's soft shadow needs above and below it inside the clipped
 * row. The frame takes it back as negative margin so the shelf sits where
 * its title says, as in every other list.
 */
export const SHELF_ROOM = { top: 6, bottom: 18 } as const;

const styles = StyleSheet.create({
  frame: { marginTop: -SHELF_ROOM.top, marginBottom: -SHELF_ROOM.bottom },
  content: {
    paddingHorizontal: space.gutter,
    paddingTop: SHELF_ROOM.top,
    paddingBottom: SHELF_ROOM.bottom,
  },
  still: { flexDirection: "row" },
});
