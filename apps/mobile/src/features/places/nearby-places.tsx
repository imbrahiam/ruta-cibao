import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { type ReactNode, useRef } from "react";
import { View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { useHiddenTargets } from "@/features/safety/hidden-targets";
import { orpc } from "@/lib/api";
import { ACTIVITY_LEAD, ActivityRow, GroupHeader, RowGroup } from "@/ui/list";
import { PlaceThumb } from "@/ui/place-thumb";
import { RowsSkeleton } from "@/ui/rows-skeleton";
import { ErrorStateView, Reveal } from "@/ui/states";
import { Text } from "@/ui/text";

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
        <RowsSkeleton rows={3} lead={ACTIVITY_LEAD} />
      ) : !items ? (
        <ErrorStateView
          offline={isNetworkError(nearby.error)}
          onRetry={() => void nearby.refetch()}
          layout="inline"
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
                <ActivityRow
                  key={item.slug}
                  testID={`nearby-place-${item.slug}`}
                  title={item.name}
                  meta={item.category.name}
                  accessibilityLabel={`${item.name}, ${item.category.name}, ${distance}`}
                  leading={
                    <PlaceThumb
                      icon={item.category.icon}
                      color={item.category.color}
                      thumbnailUrl={item.thumbnailUrl}
                      source={item.thumbnailSource}
                      size={ACTIVITY_LEAD}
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
