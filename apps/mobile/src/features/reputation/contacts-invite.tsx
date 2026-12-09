import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { router } from "expo-router";
import * as SMS from "expo-sms";
import {
  Check,
  ChevronLeft,
  Lock,
  MessageSquare,
  Search,
  Share2,
  UserRound,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActionSheetIOS,
  Alert,
  Linking,
  Platform,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { initialsOf } from "@/ui/people";
import { PressableScale } from "@/ui/pressable";
import { Skeleton, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { personTone, radius, space, useTheme } from "@/ui/theme";
import {
  askForContacts,
  type ContactsAccess,
  displayPhone,
  fold,
  type InviteContact,
  readInviteContacts,
} from "./invite-contacts";
import { useInviteMessage } from "./invite-home";

/** A contact's photo when the address book has one; soft initials otherwise. */
function ContactFace({ contact }: { contact: InviteContact }) {
  const { scheme } = useTheme();
  const tone = personTone(contact.name, scheme);
  return (
    <View
      style={[styles.face, { backgroundColor: tone.fill }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {contact.photo ? (
        <Image
          source={contact.photo}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
      ) : (
        <Text weight="600" style={{ color: tone.ink }}>
          {initialsOf(contact.name)}
        </Text>
      )}
    </View>
  );
}

/**
 * Pick who to invite. The address book is read on this phone and stays here;
 * the SMS button opens Messages with the invitation written and one recipient,
 * and the row confirms once it went. Back returns to the invite, the X leaves.
 */
export function ContactsInvite() {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const tc = useTranslations("common");
  const insets = useSafeAreaInsets();
  const message = useInviteMessage();
  const [access, setAccess] = useState<ContactsAccess | null>(null);
  const [contacts, setContacts] = useState<InviteContact[] | null>(null);
  const [query, setQuery] = useState("");
  const [invited, setInvited] = useState<ReadonlySet<string>>(new Set());
  const [canText, setCanText] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      const result = await askForContacts().catch(() => "denied" as const);
      if (!live) return;
      setAccess(result);
      if (result !== "granted") return;
      const [people, text] = await Promise.all([
        readInviteContacts().catch(() => []),
        SMS.isAvailableAsync().catch(() => false),
      ]);
      if (!live) return;
      setCanText(text);
      setContacts(people);
    })();
    return () => {
      live = false;
    };
  }, []);

  const shown = useMemo(() => {
    const needle = fold(query);
    if (!contacts || !needle) return contacts ?? [];
    return contacts.filter((contact) => fold(contact.name).includes(needle));
  }, [contacts, query]);

  const markInvited = useCallback((id: string) => {
    setInvited((current) => new Set(current).add(id));
  }, []);

  const shareInstead = useCallback(
    async (contact: InviteContact) => {
      if (!message) return;
      const result = await Share.share({ message });
      if (result.action === Share.sharedAction) markInvited(contact.id);
    },
    [markInvited, message],
  );

  const composeText = useCallback(
    async (contact: InviteContact, number: string) => {
      if (!message) return;
      try {
        const { result } = await SMS.sendSMSAsync([number], message);
        // Android gives no verdict once Messages opens; a cancel is the only "no".
        if (result !== "cancelled") markInvited(contact.id);
      } catch {
        await shareInstead(contact);
      }
    },
    [markInvited, message, shareInstead],
  );

  const invite = useCallback(
    (contact: InviteContact) => {
      if (!canText) {
        void shareInstead(contact);
        return;
      }
      const [only] = contact.numbers;
      if (contact.numbers.length === 1 && only) {
        void composeText(contact, only.value);
        return;
      }
      const options = contact.numbers.map((entry) =>
        [entry.label, displayPhone(entry.value)].filter(Boolean).join(": "),
      );
      if (Platform.OS === "ios") {
        ActionSheetIOS.showActionSheetWithOptions(
          {
            title: t("chooseNumber"),
            options: [...options, tc("cancel")],
            cancelButtonIndex: options.length,
          },
          (index) => {
            const picked = contact.numbers[index];
            if (picked) void composeText(contact, picked.value);
          },
        );
        return;
      }
      Alert.alert(t("chooseNumber"), undefined, [
        ...contact.numbers.slice(0, 3).map((entry, index) => ({
          text: options[index] ?? entry.value,
          onPress: () => void composeText(contact, entry.value),
        })),
        { text: tc("cancel"), style: "cancel" as const },
      ]);
    },
    [canText, composeText, shareInstead, t, tc],
  );

  const shareLink = message ? (
    <PillButton
      label={t("shareLink")}
      icon={Share2}
      kind="outline"
      compact
      fill={false}
      onPress={() => void Share.share({ message })}
    />
  ) : null;

  const leave = () => router.dismissTo("/account/profile");

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.grouped,
          paddingTop: Math.max(insets.top, 16),
        },
      ]}
    >
      <View style={styles.bar}>
        <IconButton
          icon={ChevronLeft}
          label={tc("back")}
          onPress={() => router.back()}
          variant="glass"
          haptic="none"
        />
        <Text variant="bodyStrong" accessibilityRole="header" numberOfLines={1}>
          {t("inviteContacts")}
        </Text>
        <IconButton
          icon={X}
          label={tc("close")}
          onPress={leave}
          variant="glass"
          haptic="none"
        />
      </View>

      {access === null || (access === "granted" && contacts === null) ? (
        <View style={styles.padded}>
          <Skeleton height={52} rounded={radius.input} />
          {Array.from({ length: 6 }, (_, index) => `row-${index}`).map(
            (key) => (
              <View key={key} style={styles.skeletonRow}>
                <Skeleton width={40} height={40} rounded={20} />
                <View style={styles.skeletonText}>
                  <Skeleton width={136} height={14} />
                  <Skeleton width={96} height={12} />
                </View>
                <Skeleton width={96} height={32} rounded={16} />
              </View>
            ),
          )}
        </View>
      ) : access === "denied" ? (
        <View style={[styles.padded, styles.denied]}>
          <Text variant="title">{t("contactsDeniedTitle")}</Text>
          <Text tone="secondary">{t("contactsDeniedBody")}</Text>
          <PillButton
            label={t("openSettings")}
            onPress={() => void Linking.openSettings()}
          />
          {message ? (
            <PillButton
              label={t("shareLink")}
              icon={Share2}
              kind="outline"
              onPress={() => void Share.share({ message })}
            />
          ) : null}
        </View>
      ) : (contacts ?? []).length === 0 ? (
        <View style={styles.empty}>
          <StateView icon={UserRound} title={t("contactsEmpty")} />
          {shareLink}
        </View>
      ) : (
        <>
          <View style={styles.search}>
            <Field
              label={t("searchContacts")}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              returnKeyType="search"
              testID="invite-search"
            />
            <View style={styles.privacy}>
              <Icon as={Lock} size={15} color="textTertiary" />
              <Text variant="callout" tone="tertiary">
                {t("contactsPrivate")}
              </Text>
            </View>
          </View>
          <FlashList
            data={shown}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{
              paddingHorizontal: space.gutter,
              paddingBottom: insets.bottom + space.lg,
            }}
            ListEmptyComponent={
              <View style={styles.noMatches}>
                <Icon as={Search} size={20} color="textTertiary" />
                <Text tone="tertiary">{t("noMatches")}</Text>
              </View>
            }
            renderItem={({ item }) => {
              const done = invited.has(item.id);
              const first = item.numbers[0];
              const label = done
                ? t("invited")
                : canText
                  ? t("inviteBySms")
                  : t("prepareMessage");
              return (
                <View style={styles.contact}>
                  <ContactFace contact={item} />
                  <View style={styles.contactText}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View style={styles.numberRow}>
                      <Text variant="callout" tone="tertiary" tabular>
                        {first ? displayPhone(first.value) : ""}
                      </Text>
                      {item.numbers.length > 1 ? (
                        <View
                          style={[
                            styles.more,
                            { backgroundColor: colors.paper2 },
                          ]}
                        >
                          <Text variant="callout" weight="600" tone="tertiary">
                            +{item.numbers.length - 1}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  <PressableScale
                    onPress={() => invite(item)}
                    haptic="light"
                    accessibilityRole="button"
                    accessibilityLabel={`${label}, ${item.name}`}
                    accessibilityState={{ selected: done }}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: done
                          ? colors.paper2
                          : colors.brandSoft,
                      },
                    ]}
                  >
                    <Icon
                      as={done ? Check : MessageSquare}
                      size={15}
                      color={done ? "textSecondary" : "accent"}
                    />
                    <Text
                      variant="callout"
                      weight="600"
                      tone={done ? "secondary" : "accent"}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                  </PressableScale>
                </View>
              );
            }}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: space.sm,
  },
  padded: { padding: space.gutter, gap: space.md - 4 },
  denied: { alignItems: "stretch", gap: space.md },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.md,
  },
  search: {
    paddingHorizontal: space.gutter,
    gap: space.sm,
    paddingBottom: space.sm,
  },
  privacy: { flexDirection: "row", alignItems: "center", gap: 6 },
  noMatches: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.lg,
  },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
  },
  skeletonText: { flex: 1, gap: 6 },
  contact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingVertical: 6,
  },
  face: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  contactText: { flex: 1, gap: 2 },
  numberRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  more: {
    height: 22,
    paddingHorizontal: 7,
    borderRadius: radius.pill,
    justifyContent: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
  },
});
