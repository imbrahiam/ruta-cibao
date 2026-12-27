import {
  Host,
  Menu,
  Button as NativeButton,
  Image as NativeImage,
  Text as NativeText,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  disabled as disabledModifier,
  font,
  foregroundStyle,
  frame,
  menuIndicator,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import {
  ActionSheetIOS,
  Alert,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { useTranslations } from "use-intl";
import { PhotoFallback, useCoverPhotoState } from "@/ui/cover-photo";
import { FieldLabel } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useLargeText, useTheme } from "@/ui/theme";
import type { LocalPhoto } from "./photos";

const TILE = 92;
/** The add tile while there is no photo yet: the full row, this high. */
const FIRST_HEIGHT = 120;
const FIRST_GLYPH = 28;
/** The remove button on a photo: big enough to see and to hit. */
const REMOVE_SIZE = 36;

/**
 * Camera or library, as a native action sheet; the permission prompt comes
 * only after that choice.
 */
export function askPhotoSource(
  title: string,
  labels: { camera: string; library: string; cancel: string },
  onPick: (source: "camera" | "library") => void,
) {
  const options = [labels.camera, labels.library, labels.cancel];
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      { options, cancelButtonIndex: 2, title },
      (index) => {
        if (index === 0) onPick("camera");
        if (index === 1) onPick("library");
      },
    );
    return;
  }
  Alert.alert(title, undefined, [
    { text: labels.camera, onPress: () => onPick("camera") },
    { text: labels.library, onPress: () => onPick("library") },
    { text: labels.cancel, style: "cancel" },
  ]);
}

/**
 * The photos chosen for a contribution under the "Fotos" label, plus a tile
 * to add one (the whole row, with a camera and "Añadir una foto", while there
 * is none yet), and the rule in one line under the tiles. On iOS the tile opens
 * a menu anchored to it ("Tomar foto", "Elegir de la galería"); Android keeps
 * its chooser. The permission prompt comes only after that choice.
 */
export function PhotoStrip({
  photos,
  max,
  onAdd,
  onRemove,
  disabled,
  required = false,
  error,
}: {
  photos: LocalPhoto[];
  max: number;
  /** At least one photo is needed to send; the rule under the tiles says so. */
  required?: boolean;
  error?: string;
  onAdd: (source: "camera" | "library") => void;
  onRemove: (photo: LocalPhoto) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("contribute.photos");
  const tc = useTranslations("common");
  const { colors, scheme } = useTheme();
  const sourceLabels = {
    camera: t("camera"),
    library: t("library"),
    cancel: tc("cancel"),
  };

  const choose = () => askPhotoSource(t("add"), sourceLabels, onAdd);
  // With no photo yet the add tile spans the row: the first photo is the
  // step's main ask, not a small square beside an empty row.
  const first = photos.length === 0;
  const large = useLargeText();
  const addStyle = [
    first ? styles.first : styles.tile,
    first && large && styles.firstLarge,
    styles.add,
    { backgroundColor: colors.paper3 },
  ];

  return (
    <View style={styles.wrap}>
      <FieldLabel>{t("title")}</FieldLabel>
      <View style={styles.row}>
        {photos.map((photo, index) => (
          <PhotoTile
            key={photo.requestId}
            uri={photo.uri}
            label={t("photoLabel", { n: index + 1 })}
            removeLabel={t("remove", { n: index + 1 })}
            disabled={disabled}
            onRemove={() => onRemove(photo)}
          />
        ))}
        {photos.length < max ? (
          Platform.OS === "ios" ? (
            <View style={[addStyle, disabled && styles.off]}>
              <Host colorScheme={scheme} style={StyleSheet.absoluteFill}>
                <Menu
                  label={
                    <VStack
                      spacing={first ? space.sm : space.xs}
                      modifiers={[
                        frame({ maxWidth: 10000, maxHeight: 10000 }),
                        contentShape(shapes.rectangle()),
                      ]}
                    >
                      <NativeImage
                        systemName={first ? "camera" : "photo.badge.plus"}
                        size={first ? FIRST_GLYPH : 24}
                        color={colors.accentInk}
                      />
                      <NativeText
                        modifiers={[
                          first
                            ? font({ textStyle: "headline" })
                            : font({ textStyle: "subheadline" }),
                          foregroundStyle(
                            first ? colors.text : colors.textSecondary,
                          ),
                        ]}
                      >
                        {first ? t("add") : t("addShort")}
                      </NativeText>
                    </VStack>
                  }
                  modifiers={[
                    buttonStyle("plain"),
                    menuIndicator("hidden"),
                    accessibilityLabel(t("add")),
                    disabledModifier(!!disabled),
                  ]}
                >
                  <NativeButton
                    label={t("camera")}
                    systemImage="camera"
                    onPress={() => onAdd("camera")}
                  />
                  <NativeButton
                    label={t("library")}
                    systemImage="photo.on.rectangle"
                    onPress={() => onAdd("library")}
                  />
                </Menu>
              </Host>
            </View>
          ) : (
            <PressableScale
              onPress={choose}
              disabled={disabled}
              scaleTo={0.96}
              accessibilityRole="button"
              accessibilityLabel={t("add")}
              containerStyle={first ? styles.firstContainer : undefined}
              style={addStyle}
            >
              <Icon
                name={first ? "camera" : "imagePlus"}
                size={first ? FIRST_GLYPH : 24}
                color="accentInk"
              />
              {first ? (
                <Text variant="heading">{t("add")}</Text>
              ) : (
                <Text variant="callout" tone="secondary">
                  {t("addShort")}
                </Text>
              )}
            </PressableScale>
          )
        ) : null}
      </View>
      {error ? (
        <View style={styles.error} accessibilityLiveRegion="assertive">
          <Icon name="alertCircle" size={18} color="dangerInk" />
          <Text variant="callout" tone="danger" style={styles.flex}>
            {error}
          </Text>
        </View>
      ) : (
        <Text variant="callout" tone="secondary">
          {t(required ? "ruleRequired" : "rule", { max })}
        </Text>
      )}
    </View>
  );
}

/**
 * A chosen photo, shimmering while the file decodes, with its remove button.
 * The tile and its button are one thing to a screen reader.
 */
function PhotoTile({
  uri,
  label,
  removeLabel,
  disabled,
  onRemove,
}: {
  uri: string;
  label: string;
  removeLabel: string;
  disabled?: boolean;
  onRemove: () => void;
}) {
  const { photo, status } = useCoverPhotoState(uri, { shimmer: true });
  return (
    <View style={styles.tile} accessible={false}>
      <View
        style={StyleSheet.absoluteFill}
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
      >
        {status === "failed" ? <PhotoFallback /> : photo}
      </View>
      <View style={styles.remove}>
        <IconButton
          icon="close"
          label={removeLabel}
          size={REMOVE_SIZE}
          variant="glass"
          haptic="light"
          onPress={onRemove}
          disabled={disabled}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: radius.option,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  first: {
    width: "100%",
    height: FIRST_HEIGHT,
    borderRadius: radius.option,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  firstContainer: { width: "100%" },
  /** Taller at a large text size, so the two-line label is not clipped. */
  firstLarge: { height: undefined, minHeight: FIRST_HEIGHT * 1.5 },
  remove: { position: "absolute", top: space.xs, right: space.xs },
  error: { flexDirection: "row", alignItems: "center", gap: space.sm },
  flex: { flex: 1 },
  off: { opacity: 0.45 },
  add: {
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    // The same 2 pt edge as every pick, clear at rest.
    borderWidth: 2,
    borderColor: "transparent",
  },
});
