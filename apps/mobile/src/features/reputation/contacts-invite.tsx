import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { router } from "expo-router";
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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActionSheetIOS,
  AppState,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { Row, RowGroup } from "@/ui/list";
import { initialsOf } from "@/ui/people";
import { PressableScale } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { personTone, radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import {
  askForContacts,
  type ContactsAccess,
  checkContactsAccess,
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
  const toast = useToast();
  const [access, setAccess] = useState<ContactsAccess | null>(null);
  const [contacts, setContacts] = useState<InviteContact[] | null>(null);
  const [query, setQuery] = useState("");
  const [invited, setInvited] = useState<ReadonlySet<string>>(new Set());
  const [canText, setCanText] = useState(Platform.OS === "android");
  const [numberPicker, setNumberPicker] = useState<InviteContact | null>(null);
  const [failed, setFailed] = useState(false);
  const retryContacts = useRef<() => void>(() => {});

  useEffect(() => {
    let live = true;
    let revision = 0;
    const load = async (ask: boolean) => {
      const current = ++revision;
      const isCurrent = () => live && current === revision;
      try {
        const permission = ask
          ? await askForContacts()
          : await checkContactsAccess();
        if (!isCurrent()) return;
        setAccess(permission);
        setFailed(false);
        if (permission !== "granted") {
          setContacts(null);
          return;
        }
        const people = await readInviteContacts();
        if (isCurrent()) setContacts(people);
      } catch {
        if (isCurrent()) setFailed(true);
      }
    };
    retryContacts.current = () => void load(true);
    retryContacts.current();
    if (Platform.OS === "ios") {
      void Linking.canOpenURL("sms:").then(
        (available) => {
          if (live) setCanText(available);
        },
        () => undefined,
      );
    }
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") void load(false);
    });
    return () => {
      live = false;
      appState.remove();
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

  const shareInvitation = useCallback(
    async (contact?: InviteContact) => {
      if (!message) return;
      try {
        const result = await Share.share({ message });
        if (contact && result.action === Share.sharedAction)
          markInvited(contact.id);
      } catch {
        toast.show({ title: tc("errorTitle"), tone: "error" });
      }
    },
    [markInvited, message, tc, toast],
  );

  const composeText = useCallback(
    async (contact: InviteContact, number: string) => {
      if (!message) return;
      const recipient = number.trim().replace(/[^+0-9]/g, "");
      try {
        if (!recipient) throw new Error("Missing SMS recipient");
        const separator = Platform.OS === "ios" ? "&" : "?";
        await Linking.openURL(
          `sms:${recipient}${separator}body=${encodeURIComponent(message)}`,
        );
        // Android's native composer also treats handoff as the only available result.
        if (Platform.OS === "android") markInvited(contact.id);
      } catch {
        await shareInvitation(contact);
      }
    },
    [markInvited, message, shareInvitation],
  );

  const invite = useCallback(
    (contact: InviteContact) => {
      if (!canText) {
        void shareInvitation(contact);
        return;
      }
      const [only] = contact.numbers;
      if (contact.numbers.length === 1 && only) {
        void composeText(contact, only.value);
        return;
      }
      if (Platform.OS === "ios") {
        const options = contact.numbers.map((entry) =>
          [entry.label, displayPhone(entry.value)].filter(Boolean).join(", "),
        );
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
      } else {
        setNumberPicker(contact);
      }
    },
    [canText, composeText, shareInvitation, t, tc],
  );

  const shareLink = message ? (
    <PillButton
      label={t("shareLink")}
      icon={Share2}
      kind="outline"
      compact
      fill={false}
      onPress={() => void shareInvitation()}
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

      {failed ? (
        <ErrorStateView
          onRetry={() => {
            setFailed(false);
            retryContacts.current();
          }}
        />
      ) : access === null || (access === "granted" && contacts === null) ? (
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
              onPress={() => void shareInvitation()}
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
                    disabled={!message}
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
      {numberPicker ? (
        <Modal transparent onRequestClose={() => setNumberPicker(null)}>
          <View
            style={[styles.pickerOverlay, { backgroundColor: colors.scrim }]}
          >
            <View
              accessibilityViewIsModal
              style={[styles.picker, { backgroundColor: colors.grouped }]}
            >
              <ScrollView
                contentContainerStyle={[
                  styles.padded,
                  { paddingBottom: Math.max(insets.bottom, space.gutter) },
                ]}
              >
                <SheetHeader
                  title={t("chooseNumber")}
                  onClose={() => setNumberPicker(null)}
                />
                <RowGroup>
                  {numberPicker.numbers.map((entry) => (
                    <Row
                      key={entry.value}
                      title={displayPhone(entry.value)}
                      subtitle={entry.label ?? undefined}
                      icon={MessageSquare}
                      onPress={() => {
                        setNumberPicker(null);
                        void composeText(numberPicker, entry.value);
                      }}
                    />
                  ))}
                </RowGroup>
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pickerOverlay: { flex: 1, justifyContent: "flex-end" },
  picker: {
    maxHeight: "72%",
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
  },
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
