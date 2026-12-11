import {
  Host as ComposeHost,
  RNHostView as ComposeRNHostView,
  Text as ComposeText,
  DropdownMenu,
  DropdownMenuItem,
} from "@expo/ui/jetpack-compose";
import {
  Host,
  Menu,
  Button as NativeButton,
  RNHostView,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  menuIndicator,
  menuStyle,
} from "@expo/ui/swift-ui/modifiers";
import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { ActivityRow, GroupHeader } from "@/ui/list";
import { initialsOf } from "@/ui/people";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { personTone, radius, space, type, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import {
  displayPhone,
  fold,
  hasContactsAccess,
  type InviteContact,
  readInviteContacts,
} from "./invite-contacts";
import { useInvite } from "./use-reputation";

/** Initials on the person's own soft colour stay under a photo that fails. */
function ContactFace({ contact }: { contact: InviteContact }) {
  const { scheme } = useTheme();
  const tone = personTone(contact.name, scheme);
  const [failed, setFailed] = useState<string | null>(null);
  const photo =
    contact.photo && contact.photo !== failed ? contact.photo : null;
  return (
    <View
      style={[styles.face, { backgroundColor: tone.fill }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {photo ? (
        <Image
          source={photo}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          onError={() => setFailed(photo)}
        />
      ) : (
        <Text weight="600" style={{ color: tone.ink }}>
          {initialsOf(contact.name)}
        </Text>
      )}
    </View>
  );
}

/** The quiet compact pill, drawn as a view so a native menu can wear it. */
function MenuPill({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[styles.menuPill, { backgroundColor: colors.paper3 }]}
    >
      <Icon name="message" size={16} color="text" weight="semibold" />
      <Text style={[type.callout, { fontWeight: "600" }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** A contact with several numbers: the invite button opens a native menu of them. */
function NumberMenu({
  contact,
  disabled,
  onPick,
}: {
  contact: InviteContact;
  disabled: boolean;
  onPick: (number: string) => void;
}) {
  const t = useTranslations("reputation");
  const { colors, scheme } = useTheme();
  const entries = contact.numbers.map((entry) => ({
    value: entry.value,
    label: [entry.label, displayPhone(entry.value)].filter(Boolean).join(", "),
  }));
  const label = t("inviteAction");
  const [open, setOpen] = useState(false);
  if (Platform.OS === "ios") {
    return (
      <Host matchContents colorScheme={scheme} seedColor={colors.text}>
        <Menu
          label={
            <RNHostView matchContents>
              <MenuPill label={label} />
            </RNHostView>
          }
          modifiers={[
            menuStyle("button"),
            buttonStyle("plain"),
            menuIndicator("hidden"),
            accessibilityLabel(`${label}, ${contact.name}`),
          ]}
        >
          {entries.map((entry) => (
            <NativeButton
              key={entry.value}
              label={entry.label}
              systemImage="message"
              onPress={() => !disabled && onPick(entry.value)}
            />
          ))}
        </Menu>
      </Host>
    );
  }
  // Compose's menu is controlled: the pill opens it, a pick or a tap outside closes it.
  return (
    <ComposeHost matchContents colorScheme={scheme} seedColor={colors.text}>
      <DropdownMenu expanded={open} onDismissRequest={() => setOpen(false)}>
        <DropdownMenu.Trigger>
          <ComposeRNHostView matchContents>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${contact.name}`}
              onPress={() => setOpen(true)}
            >
              <MenuPill label={label} />
            </Pressable>
          </ComposeRNHostView>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          {entries.map((entry) => (
            <DropdownMenuItem
              key={entry.value}
              enabled={!disabled}
              onClick={() => {
                setOpen(false);
                onPick(entry.value);
              }}
            >
              <DropdownMenuItem.Text>
                <ComposeText>{entry.label}</ComposeText>
              </DropdownMenuItem.Text>
            </DropdownMenuItem>
          ))}
        </DropdownMenu.Items>
      </DropdownMenu>
    </ComposeHost>
  );
}

export function ContactsInvite() {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const tc = useTranslations("common");
  const insets = useSafeAreaInsets();
  const { message } = useInvite();
  const toast = useToast();
  const [contacts, setContacts] = useState<InviteContact[] | "denied" | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [invited, setInvited] = useState<ReadonlySet<string>>(new Set());
  const [canText, setCanText] = useState(Platform.OS === "android");
  const [failed, setFailed] = useState(false);
  const retryContacts = useRef<() => void>(null);

  useEffect(() => {
    let live = true;
    let revision = 0;
    const load = async (ask: boolean) => {
      const current = ++revision;
      const isCurrent = () => live && current === revision;
      try {
        const granted = await hasContactsAccess(ask);
        if (!isCurrent()) return;
        setFailed(false);
        if (!granted) {
          setContacts("denied");
          return;
        }
        setContacts((previous) => (previous === "denied" ? null : previous));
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
    if (!Array.isArray(contacts)) return [];
    const needle = fold(query);
    return needle
      ? contacts.filter((contact) => fold(contact.name).includes(needle))
      : contacts;
  }, [contacts, query]);

  const markInvited = (id: string) => {
    setInvited((current) => new Set(current).add(id));
  };

  const shareInvitation = async (contact?: InviteContact) => {
    if (!message) return;
    try {
      const result = await Share.share({ message });
      if (contact && result.action === Share.sharedAction)
        markInvited(contact.id);
    } catch {
      toast.show({ title: tc("errorTitle"), tone: "error" });
    }
  };

  const composeText = async (contact: InviteContact, number: string) => {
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
  };

  const invite = (contact: InviteContact) => {
    if (!canText) {
      void shareInvitation(contact);
      return;
    }
    const [only] = contact.numbers;
    if (only) void composeText(contact, only.value);
  };

  const renderContact = ({
    item,
    index,
  }: {
    item: InviteContact;
    index: number;
  }) => {
    const done = invited.has(item.id);
    const first = item.numbers[0];
    const label = done
      ? t("invited")
      : canText
        ? t("inviteBySms")
        : t("prepareMessage");
    return (
      <View
        style={[
          styles.contact,
          { backgroundColor: colors.card },
          index === 0 && styles.first,
          index === shown.length - 1 && styles.last,
        ]}
      >
        <ActivityRow
          title={item.name}
          meta={first ? displayPhone(first.value) : undefined}
          leading={<ContactFace contact={item} />}
          trailing={
            !done && canText && item.numbers.length > 1 ? (
              <NumberMenu
                contact={item}
                disabled={!message}
                onPick={(number) => void composeText(item, number)}
              />
            ) : (
              <PillButton
                label={done ? label : t("inviteAction")}
                icon={done ? "check" : "message"}
                kind="quiet"
                compact
                fill={false}
                disabled={!message}
                accessibilityHint={`${label}, ${item.name}`}
                onPress={() => invite(item)}
              />
            )
          }
        />
      </View>
    );
  };
  const denied = !failed && contacts === "denied";
  const empty = !failed && Array.isArray(contacts) && contacts.length === 0;
  const share =
    message && (denied || empty) ? (
      <PillButton
        label={t("shareLink")}
        icon="share"
        kind={denied ? "quiet" : "ink"}
        onPress={() => void shareInvitation()}
      />
    ) : undefined;

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.page,
          paddingTop: Math.max(insets.top, 16),
        },
      ]}
    >
      <View style={styles.bar}>
        <IconButton
          icon="chevronLeft"
          label={tc("back")}
          onPress={() => router.back()}
          variant="glass"
          haptic="none"
        />
        <Text variant="bodyStrong" accessibilityRole="header" numberOfLines={1}>
          {t("inviteContacts")}
        </Text>
        <IconButton
          icon="close"
          label={tc("close")}
          onPress={() => router.dismissTo("/account/profile")}
          variant="glass"
          haptic="none"
        />
      </View>

      {failed ? (
        <ErrorStateView
          onRetry={() => {
            setFailed(false);
            retryContacts.current?.();
          }}
        />
      ) : contacts === null ? (
        <View style={styles.padded}>
          <Skeleton height={52} rounded={radius.input} />
          {Array.from({ length: 6 }, (_, index) => `row-${index}`).map(
            (key) => (
              <View key={key} style={[styles.row, styles.skeletonRow]}>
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
      ) : contacts === "denied" ? (
        <View
          style={[
            styles.empty,
            { paddingBottom: ACTION_BAR_SPACE + insets.bottom + space.xxl },
          ]}
        >
          <StateView
            icon="lock"
            title={t("contactsDeniedTitle")}
            body={t("contactsDeniedBody")}
          />
        </View>
      ) : contacts.length === 0 ? (
        <View
          style={[
            styles.empty,
            { paddingBottom: ACTION_BAR_SPACE + insets.bottom },
          ]}
        >
          <StateView icon="user" title={t("contactsEmpty")} />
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
            <View style={styles.inlineRow}>
              <Icon name="lock" size={15} color="textTertiary" />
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
            ListHeaderComponent={
              shown.length ? (
                <GroupHeader title={t("contactsSection")} first />
              ) : null
            }
            ListEmptyComponent={
              <StateView icon="search" title={t("noMatches")} />
            }
            renderItem={renderContact}
          />
        </>
      )}
      {denied || share ? (
        <ActionBar secondary={denied ? share : undefined}>
          {denied ? (
            <PillButton
              label={t("openSettings")}
              icon="settings"
              onPress={() => void Linking.openSettings()}
            />
          ) : (
            share
          )}
        </ActionBar>
      ) : null}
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
  row: { flexDirection: "row", alignItems: "center", gap: space.md - 4 },
  skeletonRow: { minHeight: 56 },
  skeletonText: { flex: 1, gap: 6 },
  menuPill: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
  },
  contact: { paddingHorizontal: space.sm },
  first: {
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
  },
  last: {
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
  },
  face: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  inlineRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
});
