import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { useHiddenTargets } from "@/features/safety/hidden-targets";
import { orpc } from "@/lib/api";
import { PlaceThumb } from "@/ui/place-thumb";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";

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
    enabled,
  });
  const items = nearby.data?.filter(
    (item) => item.slug !== slug && !hidden.places.has(item.slug),
  );
  if (!enabled || !items?.length) return null;
  return (
    <View style={styles.content}>
      <Text variant="title3" accessibilityRole="header">
        {t("nearby")}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {items.map((item) => (
          <Card
            key={item.slug}
            style={styles.card}
            accessibilityLabel={item.name}
            onPress={() => {
              if (onPlace) onPlace(item.slug);
              else
                router.push({
                  pathname: "/place/[slug]",
                  params: { slug: item.slug },
                });
            }}
          >
            <PlaceThumb
              icon={item.category.icon}
              color={item.category.color}
              thumbnailUrl={item.thumbnailUrl}
              source={item.thumbnailSource}
              size={44}
            />
            <Text variant="bodyStrong" numberOfLines={2}>
              {item.name}
            </Text>
            <Text variant="callout" tone="secondary">
              {item.distanceMeters < 1000
                ? t("meters", { value: Math.round(item.distanceMeters) })
                : t("kilometers", {
                    value: format.number(item.distanceMeters / 1000, {
                      maximumFractionDigits: 1,
                    }),
                  })}
            </Text>
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.sm },
  row: { gap: space.sm, paddingBottom: space.xs },
  card: { width: 156, gap: space.xs },
});
