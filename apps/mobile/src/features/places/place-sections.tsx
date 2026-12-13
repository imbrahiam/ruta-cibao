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
  AccessibilityInfo,
  Linking,
  Platform,
  StyleSheet,
  useWindowDimensions,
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
import { PillButton } from "@/ui/button";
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
import {
  type DayRun,
  isEveryDay,
  parseOpeningHours,
  shortTime,
} from "./opening-hours";
import type { PlaceInfo, usePlaceSave } from "./place-data";

type Place = NonNullable<PlaceInfo>;
/**
 * The hours as a person says them: "Lun a vie, 8:00 a 12:00 y 14:00 a 18:00",
 * one line per rule. Text that is not in OpenStreetMap's form is shown as
 * written.
 */
function useHoursText() {
  const t = useTranslations("place");
  const list = (items: string[]) =>
    items.length > 1
      ? t("hoursList", {
          items: items.slice(0, -1).join(", "),
          last: items[items.length - 1] ?? "",
        })
      : (items[0] ?? "");
  const day = (run: DayRun) =>
    run.from === run.to
      ? t("hoursDay", { day: run.from })
      : t("hoursRun", {
          from: t("hoursDay", { day: run.from }),
          to: t("hoursDay", { day: run.to }),
        });
  return (raw: string) => {
    const hours = parseOpeningHours(raw);
    if (!hours) return raw;
    if (hours.always) return t("hoursAlways");
    return hours.rules
      .map(({ days, times }) => {
        const line = t("hoursRule", {
          days: isEveryDay(days)
            ? t("hoursEveryDay")
            : list((days ?? []).map(day)),
          times: times
            ? list(
                times.map((run) =>
                  t("hoursRun", {
                    from: shortTime(run.from),
                    to: shortTime(run.to),
                  }),
                ),
              )
            : t("hoursClosed"),
        });
        return line.charAt(0).toLocaleUpperCase("es") + line.slice(1);
      })
      .join("\n");
  };
}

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
 * its colour), its town, and how sure the neighbours are. The row wraps
 * before it cuts anything. In the map sheet (`onClose`) the title row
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
  const trust = shownTrust(anyTrust, Boolean(onClose));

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
          variant="headline"
          accessibilityRole="header"
          numberOfLines={3}
          testID="place-name"
        >
          {name}
        </Text>
      )}
      <View style={styles.tags}>
        {category.name ? (
          <StatusTag
            label={category.name}
            icon={categoryIcon(category.icon)}
            color={tone.ink}
            fill={tone.wash}
            style={styles.shrink}
          />
        ) : null}
        {municipality ? (
          <StatusTag
            label={municipality}
            icon="building"
            style={styles.shrink}
          />
        ) : null}
        {trust ? (
          <StatusTag
            label={t(`trust.${trust.state}`)}
            style={styles.shrink}
            {...TRUST[trust.state]}
          />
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
  const { fontScale } = useWindowDimensions();
  // The glyph and the tile grow with the word, to the same cap as every control.
  const grow = Math.min(fontScale, CONTROL_CAP);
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
          size={Math.round(TILE_GLYPH * grow)}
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
        style={[
          styles.tile,
          { backgroundColor: fill, minHeight: TILE_HEIGHT * grow },
        ]}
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
      style={[
        styles.tile,
        { backgroundColor: fill, minHeight: TILE_HEIGHT * grow },
        selected && { borderColor: colors.accentInk },
      ]}
    >
      {face}
    </PressableScale>
  );
}

const TILE_GLYPH = 22;
const TILE_HEIGHT = 60;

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
  // Say it when a tap changed it: never on mount, nor when the saved list
  // first loads and the answer arrives on its own.
  const announced = useRef(saved.selected);
  const tapped = useRef(false);
  useEffect(() => {
    if (announced.current === saved.selected) return;
    announced.current = saved.selected;
    if (!tapped.current) return;
    tapped.current = false;
    AccessibilityInfo.announceForAccessibility(
      t(saved.selected ? "saved" : "unsaved"),
    );
  }, [saved.selected, t]);

  return (
    <TileRow>
      {directions ? <DirectionsTile destination={directions} /> : null}
      <ActionTile
        icon={saved.selected ? "bookmarkCheck" : "bookmark"}
        label={t(saved.selected ? "savedLabel" : "save")}
        onPress={() => {
          tapped.current = true;
          saved.toggle();
        }}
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

/** More than this and the description folds behind "Ver más". */
const LONG_DESCRIPTION = 180;
const FOLDED_LINES = 4;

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
  const [unfolded, setUnfolded] = useState(false);
  const description = place?.description;
  const long = (description?.length ?? 0) > LONG_DESCRIPTION;
  const address = place?.address;
  const hoursText = useHoursText();
  const hours = contact?.openingHours
    ? hoursText(contact.openingHours)
    : undefined;
  const phone = contact?.contactPhone;
  const whatsapp = contact?.whatsapp;
  const openContact = (url: string) =>
    void Linking.openURL(url).catch(() =>
      toast.show({
        title: t("common.errorTitle"),
        body: t("place.openFailed"),
        tone: "error",
      }),
    );

  return (
    <>
      {description ? (
        <View style={styles.description}>
          <Text
            variant="lead"
            numberOfLines={long && !unfolded ? FOLDED_LINES : undefined}
          >
            {description}
          </Text>
          {long ? (
            <PillButton
              label={t(
                unfolded ? "place.descriptionLess" : "place.descriptionMore",
              )}
              icon={unfolded ? "chevronUp" : "chevronDown"}
              kind="tonal"
              compact
              fill={false}
              onPress={() => setUnfolded(!unfolded)}
              testID="place-description-toggle"
            />
          ) : null}
        </View>
      ) : null}
      {address || hours || phone || whatsapp ? (
        <RowGroup fill={fill}>
          {address ? (
            <Row
              icon="pin"
              title={t("place.address")}
              subtitle={address}
              subtitleLines={4}
              testID="place-address"
            />
          ) : null}
          {hours ? (
            <Row
              icon="clock"
              title={t("place.hours")}
              subtitle={hours}
              subtitleLines={6}
              testID="place-hours"
            />
          ) : null}
          {phone ? (
            <Row
              icon="phone"
              title={t("place.call")}
              value={phone}
              testID="place-call"
              accessibilityHint={t("place.callHint")}
              onPress={() => openContact(`tel:${phone.replace(/[^\d+]/g, "")}`)}
            />
          ) : null}
          {whatsapp ? (
            <Row
              icon="chat"
              title={t("place.whatsapp")}
              value={whatsapp}
              testID="place-whatsapp"
              accessibilityHint={t("place.whatsappHint")}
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
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
  },
  shrink: { flexShrink: 1 },
  description: { gap: space.sm, alignItems: "flex-start" },
  tileRows: { gap: space.sm },
  // Stretched rows: every tile takes the tallest tile's height.
  tiles: { flexDirection: "row", gap: space.sm },
  slot: { flex: 1, flexBasis: 0, minWidth: 0 },
  /** The 2 pt edge is always there (clear at rest), so a pick never moves the face. */
  tile: {
    flexGrow: 1,
    paddingVertical: space.sm - 2,
    borderWidth: 2,
    borderColor: "transparent",
    borderRadius: radius.option,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.xs - 2,
  },
});
