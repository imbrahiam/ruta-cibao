import type { ContentTarget } from "@ruta/contracts";
import { router, Stack } from "expo-router";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
import { ScrollEdge } from "@/ui/scroll-edge";
import { SheetHeader } from "@/ui/sheet-header";
import { NavButton } from "@/ui/surfaces";
import { type BadgeTone, StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import {
  badgeColors,
  CONTROL_CAP,
  curve,
  ease,
  pinTone,
  radius,
  space,
  spring,
  timing,
  useLargeText,
  useTheme,
} from "@/ui/theme";
import { useToast } from "@/ui/toast";
import type { PlaceInfo, usePlaceSave } from "./place-data";
import { HEADER_ROW } from "./place-media";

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

const BAND_FADE = 16;

/**
 * What a detail page that runs its picture or map under the status bar adds
 * once that has scrolled away: a solid page-coloured band under the clock and
 * the back and menu buttons with a short fade below it, and the page's title
 * in the iOS header. A page that cannot go back (the root of a modal stack)
 * gets a close button where the back chevron would be.
 */
export function DetailChrome({
  title,
  scrolled,
}: {
  title: string;
  scrolled: boolean;
}) {
  const t = useTranslations("common");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  return (
    <>
      {Platform.OS === "ios" ? (
        <Stack.Screen
          options={{
            title: scrolled ? title : "",
            headerLeft: router.canGoBack()
              ? undefined
              : () => (
                  <NavButton
                    icon="close"
                    label={t("close")}
                    onPress={() => router.dismiss()}
                  />
                ),
          }}
        />
      ) : null}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.band,
          {
            height: insets.top + HEADER_ROW,
            backgroundColor: colors.page,
            opacity: scrolled ? 1 : 0,
            transitionProperty: "opacity",
            transitionDuration: reduced ? 0 : timing.fast,
            transitionTimingFunction: curve.out,
          },
        ]}
      >
        <ScrollEdge visible height={BAND_FADE} />
      </Animated.View>
    </>
  );
}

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
  const tone = badgeColors(pinTone(category.color), scheme);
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
 * One labelled action: its glyph over a short word, as wide as the word and
 * growing to fill the row. `prominent` is the row's one main action, filled like the main pill.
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
      maxFontSizeMultiplier={CONTROL_CAP}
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
      // The native menu has no width of its own: an unseen word gives the
      // tile its content size, like the other tiles in the row.
      <View style={[styles.slot, styles.tile]}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <TileLabel color="transparent">{t("directions")}</TileLabel>
        </View>
        <View style={StyleSheet.absoluteFill}>
          <DirectionsMenu
            destination={destination}
            label={t("directions")}
            look="tile"
            testID="place-directions"
          />
        </View>
      </View>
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
 * The tiles share one row, each as wide as its word and growing to fill it;
 * at a large text size they go two by two.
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
    <TileRow>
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
  band: { position: "absolute", top: 0, left: 0, right: 0 },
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
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  slot: { flexGrow: 1, flexBasis: "auto" },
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
