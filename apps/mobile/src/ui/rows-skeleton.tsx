import { StyleSheet, View } from "react-native";
import { ACTIVITY_LEAD, ROW_GAP, ROW_TILE, RowGroup } from "./list";
import { Skeleton, SkeletonLine } from "./states";
import { radius, space } from "./theme";

/**
 * Rows that are still loading, drawn like the real ones (a leading tile, a
 * title and a shorter line under it) on the same group card, so the content
 * replaces them without a jump. `lead` is `ROW_TILE` for a `Row` and
 * `ACTIVITY_LEAD` for an `ActivityRow`.
 */
export function RowsSkeleton({
  rows = 2,
  lead = ROW_TILE,
  fill,
}: {
  rows?: number;
  lead?: number;
  fill?: "card" | "paper3";
}) {
  return (
    <RowGroup fill={fill}>
      {Array.from({ length: rows }, (_, index) => (
        <View
          // The rows are identical placeholders: their order is their identity.
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          key={index}
          style={[
            styles.row,
            { paddingVertical: lead === ACTIVITY_LEAD ? space.md : 12 },
          ]}
        >
          <Skeleton
            width={lead}
            height={lead}
            rounded={lead === ACTIVITY_LEAD ? radius.option : radius.field}
          />
          <View style={styles.text}>
            <SkeletonLine width="60%" />
            <SkeletonLine width="40%" />
          </View>
        </View>
      ))}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    paddingHorizontal: space.md,
  },
  text: { flex: 1 },
});
