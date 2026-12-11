import type { ContentTarget } from "@ruta/contracts";
import {
  Children,
  type ComponentProps,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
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
  CONTROL_CAP,
  ease,
  pinTone,
  radius,
  space,
  spring,
  useLargeText,
  useTheme,
} from "@/ui/theme";
import { useToast } from "@/ui/toast";
import type { PlaceInfo, usePlaceSave } from "./place-data";

type Place = NonNullable<PlaceInfo>;
const TRUST = {
  established: { tone: "success", icon: "shieldCheck" },
  confirmed: { tone: "success", icon: "checkCircle" },
  new: { tone: "accent", icon: "sparkles" },
  doubted: { tone: "warning", icon: "helpCircle" },
} satisfies Record<
  NonNullable<Place["trust"]>["state"],
  { tone: BadgeTone; icon: IconName }
>;

/**
 * Which trust states a chip shows: only what happened. The map sheet shows
 * only "doubted", the one that changes whether to go; the page also shows a
 * confirmation and a new member submission. "established" is never shown:
 * it is the default, not an event.
 */
function shownTrust(
  trust: Place["trust"] | undefined,
  inSheet: boolean,
): NonNullable<Place["trust"]> | null {
  if (!trust || trust.state === "established") return null;
  return inSheet && trust.state !== "doubted" ? null : trust;
}

/**
 * The place's name, then one row of tags in one family: its kind (glyph in
 * its colour), its town, and how sure the neighbours are. When the row does
 * not fit, the town goes first. In the map sheet (`onClose`) the title row
 * carries the "…" menu (`menu`) beside the close button.
 */
export function PlaceHeader({
  name,
  category,
  municipality,
  trust: anyTrust,
  onClose,
  menu,
}: {
  name: string;
  category: Pick<Place["category"], "name" | "icon" | "color">;
  municipality: string;
  trust: Place["trust"] | undefined;
  onClose?: () => void;
  /** The sheet's "…": report the place or hide its author. None for one's own. */
  menu?: { target: ContentTarget; onHidden: () => void } | null;
}) {
  const t = useTranslations("place");
  const { scheme } = useTheme();
  const tone = badgeColors(pinTone(category.color), scheme);
  const [size, setSize] = useState({ row: 0, category: 0, town: 0, trust: 0 });
  const trust = shownTrust(anyTrust, Boolean(onClose));
  const gaps = space.sm * ((category.name ? 1 : 0) + (trust ? 1 : 0));
  const townFits =
    size.row === 0 ||
    size.category + size.town + (trust ? size.trust : 0) + gaps <= size.row;
  const measure = (key: keyof typeof size) => (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setSize((now) =>
      Math.abs(now[key] - width) < 0.5 ? now : { ...now, [key]: width },
    );
  };

  return (
    <View style={styles.titleBlock}>
      {onClose ? (
        <SheetHeader
          title={name}
          onClose={onClose}
          trailing={
            menu ? (
              <ContentMenu
                target={menu.target}
                onHidden={menu.onHidden}
                variant="glass"
              />
            ) : null
          }
        />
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
              color={tone.ink}
              fill={tone.wash}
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
            <StatusTag label={municipality} icon="building" />
          </View>
        ) : null}
        {trust ? (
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
 * One labelled action: its glyph over one word, in a tile as wide as its
 * neighbours (four fit across the narrowest phone, so the words are short). `prominent` is the row's one main action, filled
 * like the main pill. Without `onPress` it is only the face under a native
 * control (the iOS directions menu), hidden from the screen reader.
 */
function ActionTile({
  icon,
  label,
  spoken,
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
  /** The full phrase for a screen reader, when the visible word is shorter. */
  spoken?: string;
  onPress?: () => void;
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
  const face = (
    <>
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
    </>
  );
  if (!onPress) {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.tile, { backgroundColor: fill }]}
      >
        {face}
      </View>
    );
  }
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      haptic={haptic}
      accessibilityRole="button"
      accessibilityLabel={spoken ?? label}
      accessibilityState={{ selected }}
      containerStyle={styles.slot}
      style={[styles.tile, { backgroundColor: fill }]}
    >
      {face}
    </PressableScale>
  );
}

const TILE_GLYPH = 22;

/** A tile's word: centred, one line, capped like every control. */
function TileLabel({ color, children }: { color: string; children: string }) {
  return (
    <Text
      variant="callout"
      weight="600"
      align="center"
      numberOfLines={1}
      maxFontSizeMultiplier={CONTROL_CAP}
      style={{ color }}
    >
      {children}
    </Text>
  );
}

/**
 * "Cómo llegar": the filled first tile. On iOS the system menu of map apps
 * lies over the tile's face as a clear hit area, so its word is drawn like
 * every other tile's.
 */
function DirectionsTile({ destination }: { destination: Destination }) {
  const t = useTranslations("place");
  const open = useDirections(destination);
  if (Platform.OS === "ios") {
    return (
      <View style={styles.slot}>
        <ActionTile icon="navigation" label={t("directionsShort")} prominent />
        <DirectionsMenu
          destination={destination}
          label={t("directions")}
          testID="place-directions"
        />
      </View>
    );
  }
  return (
    <ActionTile
      icon="navigation"
      label={t("directionsShort")}
      spoken={t("directions")}
      onPress={open.geo}
      prominent
      testID="place-directions"
    />
  );
}

/**
 * The tiles share one row in equal widths, and the row is as tall as its
 * tallest tile; at a large text size they go two by two.
 */
function TileRow({ children }: { children: ReactNode }) {
  const tiles = Children.toArray(children);
  const large = useLargeText();
  const rows =
    large && tiles.length > 2
      ? [
          { id: "top", tiles: tiles.slice(0, 2) },
          { id: "bottom", tiles: tiles.slice(2) },
        ]
      : [{ id: "all", tiles }];
  return (
    <View style={styles.tileRows}>
      {rows.map((row) => (
        <View key={row.id} style={styles.tiles}>
          {row.tiles}
        </View>
      ))}
    </View>
  );
}

/**
 * The place's actions as one row of labelled tiles: Cómo llegar first
 * (filled) when `directions` is given, then Guardar and Compartir, and
 * "En el mapa" on the place page. The "…" lives in the header.
 */
export function PlaceActions({
  item,
  saved,
  sheet = false,
  directions,
}: {
  item: Pick<Place, "name" | "slug">;
  saved: ReturnType<typeof usePlaceSave>;
  /** In the map sheet: tiles on the sheet's white, and no "En el mapa". */
  sheet?: boolean;
  directions?: Destination;
}) {
  const t = useTranslations("place");
  const { colors } = useTheme();
  const shareTarget = useShareTarget();
  const share = shareTarget(item.name, { kind: "place", ref: item.slug });
  // Tiles sit on the sheet's white or on the page's grey field.
  const surface = sheet ? colors.paper3 : colors.card;

  return (
    <TileRow>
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
      {sheet ? null : (
        <ActionTile
          icon="map"
          label={t("onMapShort")}
          spoken={t("onMap")}
          onPress={() => openPlaceOnMap(item.slug)}
          surface={surface}
        />
      )}
    </TileRow>
  );
}

/**
 * A route's actions in the same tiles: Cómo llegar (to its start) and
 * Compartir, then "En el mapa" on its page (`onMap`).
 */
export function RouteActions({
  start,
  name,
  onShare,
  onMap,
  sheet = false,
}: {
  start: { lat: number; lng: number };
  name: string;
  onShare: () => void;
  onMap?: () => void;
  /** In the map sheet: tiles on the sheet's white. */
  sheet?: boolean;
}) {
  const t = useTranslations();
  const { colors } = useTheme();
  const surface = sheet ? colors.paper3 : colors.card;
  return (
    <TileRow>
      <DirectionsTile destination={{ point: start, name }} />
      <ActionTile
        icon="share"
        label={t("common.share")}
        onPress={onShare}
        surface={surface}
      />
      {onMap ? (
        <ActionTile
          icon="map"
          label={t("place.onMapShort")}
          spoken={t("place.onMap")}
          onPress={onMap}
          surface={surface}
        />
      ) : null}
    </TileRow>
  );
}

export function PlaceFacts({
  place,
  contact,
  fill,
}: {
  place: PlaceInfo;
  contact: Place["offlineBusiness"] | undefined;
  /** The rows' card: `paper3` on the map sheet, where white would vanish in light. */
  fill?: ComponentProps<typeof RowGroup>["fill"];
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
        <RowGroup fill={fill}>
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
  // Stretched rows: every tile takes the tallest tile's height.
  tiles: { flexDirection: "row", gap: space.sm },
  slot: { flex: 1, flexBasis: 0, minWidth: 0 },
  tile: {
    flexGrow: 1,
    minHeight: 60,
    paddingVertical: space.sm,
    borderRadius: radius.option,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.xs,
  },
});
