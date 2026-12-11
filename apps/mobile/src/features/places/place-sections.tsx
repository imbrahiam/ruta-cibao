import type { ContentTarget } from "@ruta/contracts";
import { Children, type ReactNode, useEffect, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  Linking,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { openPlaceOnMap } from "@/features/discover/open-on-map";
import {
  type Destination,
  DirectionsMenu,
  useDirections,
} from "@/features/map/external-directions";
import { useShareTarget } from "@/features/map/use-share-target";
import { ContentMenu } from "@/features/safety/content-menu";
import { categoryIcon, Icon, type IconName } from "@/ui/icon";
import { Row, RowGroup } from "@/ui/list";
import { type Haptic, PressableScale } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { type BadgeTone, StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import {
  badgeColors,
  ease,
  pinTone,
  radius,
  space,
  spring,
  useTheme,
} from "@/ui/theme";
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

/**
 * The place's name, then one row of tags in one family: its kind (glyph in
 * its colour), its town, and how sure the neighbours are. When the row does
 * not fit, the town goes first.
 */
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
  const { scheme } = useTheme();
  const [size, setSize] = useState({ row: 0, category: 0, town: 0, trust: 0 });
  const showTrust = trust && (!onClose || trust.state === "established");
  const gaps = space.sm * ((category.name ? 1 : 0) + (showTrust ? 1 : 0));
  const townFits =
    size.row === 0 ||
    size.category + size.town + (showTrust ? size.trust : 0) + gaps <= size.row;
  const measure = (key: keyof typeof size) => (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setSize((now) =>
      Math.abs(now[key] - width) < 0.5 ? now : { ...now, [key]: width },
    );
  };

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
      <View style={styles.tags} onLayout={measure("row")}>
        {category.name ? (
          <View
            // Shrinks only once the town is gone, so its natural width is
            // what decides whether the town fits.
            style={townFits ? null : styles.shrink}
            onLayout={townFits ? measure("category") : undefined}
          >
            <StatusTag
              label={category.name}
              icon={categoryIcon(category.icon)}
              color={badgeColors(pinTone(category.color), scheme).ink}
              style={styles.shrink}
            />
          </View>
        ) : null}
        {municipality ? (
          <View
            style={townFits ? null : styles.measureOnly}
            accessibilityElementsHidden={!townFits}
            importantForAccessibility={
              townFits ? "auto" : "no-hide-descendants"
            }
            onLayout={measure("town")}
          >
            <StatusTag label={municipality} icon="pin" />
          </View>
        ) : null}
        {showTrust && trust ? (
          <View onLayout={measure("trust")}>
            <StatusTag
              label={t(`trust.${trust.state}`)}
              {...TRUST[trust.state]}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * One labelled action: its glyph over a short word, an equal share of the
 * row. `prominent` is the row's one main action, filled like the main pill.
 */
function ActionTile({
  icon,
  label,
  onPress,
  surface,
  prominent = false,
  selected = false,
  bounce = false,
  haptic = "none",
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** What a resting tile is filled with: the sheet's grey or the page's card. */
  surface?: string;
  prominent?: boolean;
  selected?: boolean;
  /** The glyph hops once each time `selected` turns on (saved). */
  bounce?: boolean;
  haptic?: Haptic;
  testID?: string;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const previous = useRef(selected);
  useEffect(() => {
    const turnedOn = selected && !previous.current;
    previous.current = selected;
    if (!bounce || !turnedOn || reduced) return;
    scale.set(
      withSequence(
        withTiming(1.25, { duration: 120, easing: ease.out }),
        withSpring(1, spring.pop),
      ),
    );
  }, [bounce, reduced, scale, selected]);
  const hop = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));
  const ink = prominent
    ? colors.onPrimary
    : selected
      ? colors.accentInk
      : colors.text;
  const fill = prominent
    ? colors.primary
    : selected
      ? colors.brandSoft
      : (surface ?? colors.card);
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      haptic={haptic}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      containerStyle={styles.slot}
      style={[styles.tile, { backgroundColor: fill }]}
    >
      <Animated.View style={hop}>
        <Icon
          name={icon}
          size={TILE_GLYPH}
          color={ink}
          weight="semibold"
          filled={selected}
        />
      </Animated.View>
      <TileLabel color={ink}>{label}</TileLabel>
    </PressableScale>
  );
}

const TILE_GLYPH = 22;

function TileLabel({ color, children }: { color: string; children: string }) {
  return (
    <Text
      variant="callout"
      weight="600"
      numberOfLines={1}
      maxFontSizeMultiplier={1.3}
      style={{ color }}
    >
      {children}
    </Text>
  );
}

/** "Cómo llegar": the filled first tile; a menu of map apps on iOS. */
function DirectionsTile({ destination }: { destination: Destination }) {
  const t = useTranslations("place");
  const open = useDirections(destination);
  if (Platform.OS === "ios") {
    return (
      <DirectionsMenu
        destination={destination}
        label={t("directions")}
        look="tile"
        testID="place-directions"
      />
    );
  }
  return (
    <ActionTile
      icon="navigation"
      label={t("directions")}
      onPress={open.geo}
      prominent
      testID="place-directions"
    />
  );
}

/** "Más" in the map sheet: report the place or hide its author, from anywhere on the tile. */
function MoreTile({
  target,
  onHidden,
  surface,
}: {
  target: ContentTarget;
  onHidden: () => void;
  surface: string;
}) {
  const t = useTranslations("place");
  return (
    <ContentMenu
      target={target}
      onHidden={onHidden}
      tile={{
        label: t("more"),
        style: [styles.slot, styles.tile, { backgroundColor: surface }],
      }}
    />
  );
}

/**
 * The tiles share one row while every word still fits at 14 pt; on a narrow
 * screen or a larger text size they go two by two instead of shrinking.
 */
function TileRow({
  labels,
  children,
}: {
  labels: string[];
  children: ReactNode;
}) {
  const tiles = Children.toArray(children);
  const [row, setRow] = useState(0);
  const [word, setWord] = useState(0);
  const share = (row - space.sm * (tiles.length - 1)) / tiles.length;
  const split =
    tiles.length > 2 && row > 0 && word > 0 && share < word + space.xs * 2;
  return (
    <View
      style={styles.tileRows}
      onLayout={(event) => setRow(event.nativeEvent.layout.width)}
    >
      {split ? (
        <>
          <View style={styles.tiles}>{tiles.slice(0, 2)}</View>
          <View style={styles.tiles}>{tiles.slice(2)}</View>
        </>
      ) : (
        <View style={styles.tiles}>{tiles}</View>
      )}
      <View
        style={styles.measureOnly}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={(event) => setWord(event.nativeEvent.layout.width)}
      >
        {labels.map((label) => (
          <TileLabel key={label} color="transparent">
            {label}
          </TileLabel>
        ))}
      </View>
    </View>
  );
}

/**
 * The place's actions as one row of equal labelled tiles: Cómo llegar first
 * (filled) when `directions` is given, then Guardar, Compartir, and Más in the
 * map sheet or "En el mapa" on the place page, whose "more" lives in the
 * header.
 */
export function PlaceActions({
  item,
  saved,
  isMine,
  onClose,
  directions,
}: {
  item: Pick<Place, "name" | "slug">;
  saved: ReturnType<typeof usePlaceSave>;
  isMine?: Place["isMine"];
  onClose?: () => void;
  directions?: Destination;
}) {
  const t = useTranslations("place");
  const { colors } = useTheme();
  const shareTarget = useShareTarget();
  const target = { kind: "place", ref: item.slug } as const;
  const share = shareTarget(item.name, target);
  // Tiles sit on the sheet's white or on the page's grey field.
  const surface = onClose ? colors.paper3 : colors.card;

  const labels = [
    directions ? t("directions") : null,
    t(saved.selected ? "savedLabel" : "save"),
    share.label,
    onClose ? (isMine ? null : t("more")) : t("onMap"),
  ].filter((label) => label !== null);

  return (
    <TileRow labels={labels}>
      {directions ? <DirectionsTile destination={directions} /> : null}
      <ActionTile
        icon={saved.selected ? "bookmarkCheck" : "bookmark"}
        label={t(saved.selected ? "savedLabel" : "save")}
        onPress={saved.toggle}
        surface={surface}
        selected={saved.selected}
        bounce
        haptic={saved.selected ? "none" : "light"}
        testID="place-save"
      />
      <ActionTile
        icon={share.icon}
        label={share.label}
        onPress={share.onPress}
        surface={surface}
      />
      {onClose ? (
        isMine ? null : (
          <MoreTile target={target} onHidden={onClose} surface={surface} />
        )
      ) : (
        <ActionTile
          icon="map"
          label={t("onMap")}
          onPress={() => openPlaceOnMap(item.slug)}
          surface={surface}
        />
      )}
    </TileRow>
  );
}

/**
 * A route's actions on its page, in the same tiles: Cómo llegar (to its
 * start), Compartir and En el mapa.
 */
export function RouteActions({
  start,
  name,
  onShare,
  onMap,
}: {
  start: { lat: number; lng: number };
  name: string;
  onShare: () => void;
  onMap: () => void;
}) {
  const t = useTranslations();
  return (
    <TileRow
      labels={[t("place.directions"), t("common.share"), t("place.onMap")]}
    >
      <DirectionsTile destination={{ point: start, name }} />
      <ActionTile icon="share" label={t("common.share")} onPress={onShare} />
      <ActionTile icon="map" label={t("place.onMap")} onPress={onMap} />
    </TileRow>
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
  tags: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    overflow: "hidden",
  },
  shrink: { flexShrink: 1 },
  // Still laid out, so its width is known when the row grows again.
  measureOnly: { position: "absolute", opacity: 0 },
  tileRows: { gap: space.sm },
  tiles: { flexDirection: "row", gap: space.sm },
  slot: { flex: 1 },
  tile: {
    minHeight: 60,
    borderRadius: radius.option,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.xs,
  },
});
