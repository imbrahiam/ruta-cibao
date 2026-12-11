import { router } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { focusOnMap } from "@/features/map/focus";
import { useShareTarget } from "@/features/map/use-share-target";
import { ContentMenu } from "@/features/safety/content-menu";
import { CategoryBadge } from "@/ui/category-badge";
import type { IconName } from "@/ui/icon";
import { Row, RowGroup } from "@/ui/list";
import { SheetHeader } from "@/ui/sheet-header";
import { IconButton } from "@/ui/surfaces";
import { type BadgeTone, StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import type { PlaceInfo, usePlaceSave } from "./place-data";

type Place = NonNullable<PlaceInfo>;
const TRUST = {
  established: { tone: "success", icon: "shieldCheck" },
  confirmed: { tone: "success", icon: "checkCircle" },
  new: { tone: "accent", icon: "pin" },
  doubted: { tone: "warning", icon: "helpCircle" },
} satisfies Record<
  NonNullable<Place["trust"]>["state"],
  { tone: BadgeTone; icon: IconName }
>;

export function PlaceHeader({
  name,
  category,
  municipality,
  trust,
  onClose,
}: {
  name: string;
  category: Pick<Place["category"], "name" | "icon" | "color">;
  municipality: string;
  trust: Place["trust"] | undefined;
  onClose?: () => void;
}) {
  const t = useTranslations("place");
  const { colors } = useTheme();
  return (
    <View style={styles.titleBlock}>
      {onClose ? (
        <SheetHeader title={name} onClose={onClose} />
      ) : (
        <Text
          variant="sheetTitle"
          accessibilityRole="header"
          testID="place-name"
        >
          {name}
        </Text>
      )}
      <View style={styles.row}>
        {category.name ? (
          <View style={[styles.category, { backgroundColor: colors.paper3 }]}>
            <CategoryBadge
              icon={category.icon}
              color={category.color}
              size={24}
            />
            <Text
              variant="callout"
              weight="600"
              numberOfLines={1}
              style={styles.categoryName}
            >
              {category.name}
            </Text>
          </View>
        ) : null}
        {municipality ? <StatusTag label={municipality} icon="pin" /> : null}
      </View>
      {trust && (!onClose || trust.state === "established") ? (
        <StatusTag label={t(`trust.${trust.state}`)} {...TRUST[trust.state]} />
      ) : null}
    </View>
  );
}

export function PlaceActions({
  item,
  saved,
  isMine,
  onClose,
}: {
  item: Pick<Place, "name" | "slug">;
  saved: ReturnType<typeof usePlaceSave>;
  isMine?: Place["isMine"];
  onClose?: () => void;
}) {
  const t = useTranslations("place");
  const { colors } = useTheme();
  const shareTarget = useShareTarget();
  const target = { kind: "place", ref: item.slug } as const;

  return (
    <View style={styles.row}>
      <IconButton
        icon={saved.selected ? "bookmarkCheck" : "bookmark"}
        iconColor={saved.selected ? "accentInk" : undefined}
        label={t(saved.selected ? "savedLabel" : "save")}
        onPress={saved.toggle}
        selected={saved.selected}
        size={48}
        testID="place-save"
      />
      <IconButton {...shareTarget(item.name, target)} size={48} />
      {onClose && !isMine ? (
        <View style={[styles.menu, { backgroundColor: colors.paper3 }]}>
          <ContentMenu target={target} size={48} onHidden={onClose} />
        </View>
      ) : null}
      {!onClose ? (
        <IconButton
          icon="map"
          label={t("onMap")}
          size={48}
          onPress={() => {
            focusOnMap("place", item.slug);
            router.dismissTo("/");
          }}
        />
      ) : null}
    </View>
  );
}

export function PlaceFacts({
  place,
  contact,
}: {
  place: PlaceInfo;
  contact: Place["offlineBusiness"] | undefined;
}) {
  const t = useTranslations();
  const toast = useToast();
  const address = place?.address;
  const hours = contact?.openingHours;
  const phone = contact?.contactPhone;
  const whatsapp = contact?.whatsapp;
  const openContact = (url: string) =>
    void Linking.openURL(url).catch(() =>
      toast.show({ title: t("common.errorTitle"), tone: "error" }),
    );

  return (
    <>
      {place?.description ? <Text>{place.description}</Text> : null}
      {address || hours || phone || whatsapp ? (
        <RowGroup>
          {address ? (
            <Row icon="pin" title={t("place.address")} subtitle={address} />
          ) : null}
          {hours ? (
            <Row icon="clock" title={t("place.hours")} subtitle={hours} />
          ) : null}
          {phone ? (
            <Row
              icon="phone"
              title={t("place.call")}
              value={phone}
              onPress={() => openContact(`tel:${phone.replace(/[^\d+]/g, "")}`)}
            />
          ) : null}
          {whatsapp ? (
            <Row
              icon="chat"
              title={t("place.whatsapp")}
              value={whatsapp}
              onPress={() =>
                openContact(`https://wa.me/${whatsapp.replace(/\D/g, "")}`)
              }
            />
          ) : null}
        </RowGroup>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  titleBlock: { gap: space.sm },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
  },
  category: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: space.xs,
    minHeight: 30,
    maxWidth: "100%",
    paddingStart: space.xs,
    paddingEnd: space.sm + 2,
    borderRadius: radius.pill,
  },
  categoryName: { flexShrink: 1 },
  menu: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
