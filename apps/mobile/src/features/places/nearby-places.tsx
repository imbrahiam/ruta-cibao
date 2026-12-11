import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { type ReactNode, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { useHiddenTargets } from "@/features/safety/hidden-targets";
import { orpc } from "@/lib/api";
import { ActivityRow, GroupHeader, RowGroup } from "@/ui/list";
import { PlaceThumb } from "@/ui/place-thumb";
import { ErrorStateView, Reveal, Skeleton } from "@/ui/states";
import { Text } from "@/ui/text";
import { radius, space } from "@/ui/theme";

export function NearbyPlaces({
  slug,
  point,
  enabled = true,
  onPlace,
}: {
  slug: string;
  point: { lng: number; lat: number };
  enabled?: boolean;
  onPlace?: (slug: string) => void;
}) {
  const t = useTranslations("place");
  const format = useFormatter();
  const hidden = useHiddenTargets();
  const nearby = useQuery({
    ...orpc.places.nearby.queryOptions({ input: { ...point, limit: 8 } }),
    networkMode: "always",
    enabled,
  });
  // The rows fade in only when they replace the skeleton.
  const waited = useRef(false);
  if (nearby.isPending && enabled) waited.current = true;
  const items = nearby.data?.filter(
    (item) => item.slug !== slug && !hidden.places.has(item.slug),
  );
  if (!enabled || (nearby.isSuccess && !items?.length)) return null;
  return (
    <View>
      <GroupHeader title={t("nearby")} first />
      {nearby.isPending ? (
        <Skeleton height={160} rounded={radius.card} />
      ) : !items ? (
        <ErrorStateView
          offline={isNetworkError(nearby.error)}
          onRetry={() => void nearby.refetch()}
        />
      ) : (
        <Arrive reveal={waited.current}>
          <RowGroup>
            {items.map((item) => {
              const distance =
                item.distanceMeters < 1000
                  ? t("meters", { value: Math.round(item.distanceMeters) })
                  : t("kilometers", {
                      value: format.number(item.distanceMeters / 1000, {
                        maximumFractionDigits: 1,
                      }),
                    });
              return (
                <View key={item.slug} style={styles.row}>
                  <ActivityRow
                    title={item.name}
                    accessibilityLabel={`${item.name}, ${distance}`}
                    leading={
                      <PlaceThumb
                        icon={item.category.icon}
                        color={item.category.color}
                        thumbnailUrl={item.thumbnailUrl}
                        source={item.thumbnailSource}
                        size={48}
                      />
                    }
                    trailing={
                      <Text
                        variant="callout"
                        tone="secondary"
                        tabular
                        numberOfLines={1}
                      >
                        {distance}
                      </Text>
                    }
                    onPress={() => {
                      if (onPlace) onPlace(item.slug);
                      else
                        router.push({
                          pathname: "/place/[slug]",
                          params: { slug: item.slug },
                        });
                    }}
                  />
                </View>
              );
            })}
          </RowGroup>
        </Arrive>
      )}
    </View>
  );
}

function Arrive({
  reveal,
  children,
}: {
  reveal: boolean;
  children: ReactNode;
}) {
  return reveal ? <Reveal>{children}</Reveal> : children;
}

const styles = StyleSheet.create({ row: { paddingHorizontal: space.md } });
