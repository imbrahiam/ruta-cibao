import { router } from "expo-router";
import {
  Bookmark,
  BookmarkCheck,
  CircleCheck,
  CircleHelp,
  Clock,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
} from "lucide-react-native";
import { Linking, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useExternalDirections } from "@/features/map/external-directions";
import { focusOnMap } from "@/features/map/focus";
import { useShareTarget } from "@/features/map/use-share-target";
import { ContentMenu } from "@/features/safety/content-menu";
import { Button } from "@/ui/button";
import { CategoryBadge } from "@/ui/category-badge";
import { Facts, timeFact, townFact } from "@/ui/facts";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Card, IconButton } from "@/ui/surfaces";
import { Badge, type BadgeTone } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import type { PlaceInfo, usePlaceSave } from "./place-data";

type Place = NonNullable<PlaceInfo>;
const TRUST = {
  established: { tone: "success", icon: ShieldCheck },
  confirmed: { tone: "success", icon: CircleCheck },
  new: { tone: "accent", icon: MapPin },
  doubted: { tone: "warning", icon: CircleHelp },
} satisfies Record<
  NonNullable<Place["trust"]>["state"],
  { tone: BadgeTone; icon: typeof ShieldCheck }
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
  const categoryBadge = (
    <CategoryBadge
      icon={category.icon}
      color={category.color}
      size={onClose ? 44 : 22}
      inverse={Boolean(onClose)}
    />
  );
  const facts = (
    <Facts facts={[{ text: category.name }, townFact(municipality)]} />
  );
  const status =
    trust && (!onClose || trust.state === "established") ? (
      <Badge label={t(`trust.${trust.state}`)} {...TRUST[trust.state]} />
    ) : null;

  return onClose ? (
    <>
      <SheetHeader title={name} onClose={onClose} leading={categoryBadge} />
      {facts}
      {status}
    </>
  ) : (
    <View style={styles.titleBlock}>
      <Text variant="title1" accessibilityRole="header" testID="place-name">
        {name}
      </Text>
      <View style={styles.meta}>
        {categoryBadge}
        {facts}
      </View>
      {status}
    </View>
  );
}

export function PlaceActions({
  item,
  point,
  saved,
  isMine,
  onClose,
}: {
  item: Pick<Place, "name" | "slug">;
  point: Place["location"];
  saved: ReturnType<typeof usePlaceSave>;
  isMine?: Place["isMine"];
  onClose?: () => void;
}) {
  const t = useTranslations();
  const openDirections = useExternalDirections();
  const shareTarget = useShareTarget();
  const target = { kind: "place", ref: item.slug } as const;
  const directionsLabel = t("place.directions");
  const directions = {
    icon: Navigation,
    label: directionsLabel,
    onPress: () => openDirections(point, item.name, directionsLabel),
  };
  const save = {
    icon: saved.selected ? BookmarkCheck : Bookmark,
    label: t(saved.selected ? "place.savedLabel" : "place.save"),
    onPress: saved.toggle,
    selected: saved.selected,
  };
  const share = shareTarget(item.name, target);

  return onClose ? (
    <View style={styles.sheetActions}>
      <View style={styles.directions}>
        <Button {...directions} />
      </View>
      <IconButton {...save} />
      <IconButton {...share} />
      {!isMine && <ContentMenu target={target} onHidden={onClose} />}
    </View>
  ) : (
    <View style={styles.actions}>
      <Action {...directions} primary />
      <Action {...save} testID="place-save" />
      <Action {...share} />
      <Action
        icon={MapIcon}
        label={t("place.onMap")}
        onPress={() => {
          focusOnMap("place", item.slug);
          router.dismissTo("/");
        }}
      />
    </View>
  );
}

export function PlaceFacts({
  place,
  contact,
  sheet,
}: {
  place: PlaceInfo;
  contact: Place["offlineBusiness"] | undefined;
  sheet?: boolean;
}) {
  const t = useTranslations();
  const toast = useToast();
  const address = place?.address;
  const hours = contact?.openingHours;
  const phone = contact?.contactPhone;
  const whatsapp = contact?.whatsapp;
  const contacts = [];
  if (phone) {
    const number = sheet ? phone.replace(/[^\d+]/g, "") : phone;
    contacts.push({
      key: "call",
      icon: Phone,
      label: t("place.call"),
      value: phone,
      url: `tel:${number}`,
    });
  }
  if (whatsapp) {
    contacts.push({
      key: "whatsapp",
      icon: MessageCircle,
      label: t("place.whatsapp"),
      value: whatsapp,
      url: `https://wa.me/${whatsapp.replace(/\D/g, "")}`,
    });
  }
  const description = place?.description ? (
    <Text tone="secondary" style={sheet ? undefined : styles.paragraph}>
      {place.description}
    </Text>
  ) : null;
  const openContact = (url: string) =>
    void Linking.openURL(url).catch(() =>
      toast.show({ title: t("common.errorTitle"), tone: "error" }),
    );

  return sheet ? (
    <>
      {address ? <Facts facts={[townFact(address)]} /> : null}
      {description}
      {hours ? <Facts facts={[timeFact(hours)]} /> : null}
      {contacts.length ? (
        <View style={styles.sheetActions}>
          {contacts.map(({ key, icon, label, url }) => (
            <Button
              key={key}
              label={label}
              icon={icon}
              variant="secondary"
              onPress={() => openContact(url)}
            />
          ))}
        </View>
      ) : null}
    </>
  ) : (
    <>
      {description}
      {address || hours || contacts.length ? (
        <Card padded={false}>
          {address ? (
            <InfoRow icon={MapPin} label={t("place.address")} value={address} />
          ) : null}
          {hours ? (
            <InfoRow icon={Clock} label={t("place.hours")} value={hours} />
          ) : null}
          {contacts.map(({ key, url, ...row }) => (
            <InfoRow key={key} {...row} onPress={() => Linking.openURL(url)} />
          ))}
        </Card>
      ) : null}
    </>
  );
}

function Action({
  icon,
  label,
  onPress,
  primary,
  selected,
  testID,
}: {
  icon: typeof Navigation;
  label: string;
  onPress: () => void;
  primary?: boolean;
  selected?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <PressableScale
      testID={testID}
      containerStyle={styles.flex}
      onPress={onPress}
      haptic="light"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={[
        styles.action,
        {
          backgroundColor: primary
            ? colors.accent
            : selected
              ? colors.accentSoft
              : colors.surface,
          borderColor: colors.hairline,
        },
      ]}
    >
      <Icon as={icon} size={21} color={primary ? "onAccent" : "accent"} />
      <Text
        variant="caption"
        weight="600"
        tone={primary ? "onAccent" : "accent"}
        numberOfLines={1}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

function InfoRow({
  icon,
  label,
  value,
  onPress,
}: {
  icon: typeof Navigation;
  label: string;
  value: string;
  onPress?: () => void;
}) {
  const content = (
    <View style={styles.info}>
      <Icon as={icon} size={19} color="textSecondary" />
      <View style={styles.flex}>
        <Text variant="footnote" tone="tertiary">
          {label}
        </Text>
        <Text tone={onPress ? "accent" : "primary"}>{value}</Text>
      </View>
    </View>
  );
  if (!onPress) return content;
  return (
    <PressableScale
      onPress={onPress}
      haptic="light"
      scaleTo={0.985}
      accessibilityRole="link"
      accessibilityLabel={`${label}: ${value}`}
    >
      {content}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleBlock: { gap: space.sm },
  meta: { flexDirection: "row", alignItems: "center", gap: space.sm },
  actions: { flexDirection: "row", gap: space.sm },
  sheetActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
  },
  directions: { flexGrow: 1, flexBasis: 146 },
  action: {
    minHeight: 64,
    borderRadius: radius.card,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.xs,
  },
  paragraph: { lineHeight: 24 },
  info: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 4,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 4,
  },
});
