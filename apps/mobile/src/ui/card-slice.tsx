import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { radius, raised, useTheme } from "./theme";

/**
 * One row of a virtualised list drawn as a slice of a single card: the card
 * colour and shadow of a `RowGroup`, rounded only at the list's first and last
 * row. Put an `ActivityRow` with `inset` inside; the row pads itself.
 */
export function CardSlice({
  index,
  count,
  children,
}: {
  index: number;
  count: number;
  children: ReactNode;
}) {
  const { colors, scheme } = useTheme();
  return (
    <View
      style={[
        raised(scheme),
        { backgroundColor: colors.card },
        index === 0 && styles.first,
        index === count - 1 && styles.last,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  first: {
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderCurve: "continuous",
  },
  last: {
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
    borderCurve: "continuous",
  },
});
