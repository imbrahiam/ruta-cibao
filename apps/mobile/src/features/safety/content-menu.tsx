import {
  Host as ComposeHost,
  Text as ComposeText,
  DropdownMenu,
  DropdownMenuItem,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import {
  Host,
  Image,
  Label,
  Menu,
  Button as NativeButton,
  Text as NativeText,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  contentShape,
  disabled,
  font,
  foregroundStyle,
  frame,
  labelStyle,
  lineLimit,
  menuIndicator,
  menuStyle,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import type { ContentTarget } from "@ruta/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { Icon } from "@/ui/icon";
import { GlassSurface, type IconButtonProps } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { floating, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { safetyErrorKey } from "./errors";
import { refreshHiddenTargets } from "./hidden-targets";

type MenuAction = {
  id: "share" | "report" | "block";
  label: string;
  icon: "square.and.arrow.up" | "flag" | "person.crop.circle.badge.minus";
  onPress: () => void;
  destructive?: boolean;
};

function useContentActions(
  target: ContentTarget,
  onHidden?: () => void,
  onShare?: () => void,
) {
  const t = useTranslations("safety");
  const tc = useTranslations("common");
  const toast = useToast();
  const queryClient = useQueryClient();
  const asMember = useMemberAction();

  const block = useMutation(
    orpc.safety.blockAuthor.mutationOptions({
      onSuccess: async () => {
        await refreshHiddenTargets(queryClient);
        toast.show({ title: t("block.done") });
        onHidden?.();
        // Left to run after the screen has moved on, so the content that just
        // went away is not refetched under the person's eyes.
        for (const key of [
          orpc.places.key(),
          orpc.traffic.key(),
          orpc.routes.key(),
          orpc.consultations.key(),
          orpc.safety.blocks.key(),
        ]) {
          void queryClient.invalidateQueries({ queryKey: key });
        }
      },
      onError: (error) =>
        toast.show({
          title: t(`errors.${safetyErrorKey(error)}`),
          tone: "error",
        }),
    }),
  );

  const report = () =>
    asMember(() =>
      router.push({
        pathname: "/safety/report",
        params: { kind: target.kind, ref: target.ref },
      }),
    );

  const confirmBlock = () =>
    asMember(() =>
      Alert.alert(t("block.title"), t("block.body"), [
        { text: tc("cancel"), style: "cancel" },
        {
          text: t("block.confirm"),
          style: "destructive",
          onPress: () => block.mutate({ requestId: requestId(), target }),
        },
      ]),
    );

  const actions: MenuAction[] = [
    { id: "report", label: t("report.action"), icon: "flag", onPress: report },
    {
      id: "block",
      label: t("block.action"),
      icon: "person.crop.circle.badge.minus",
      destructive: true,
      onPress: confirmBlock,
    },
  ];
  if (onShare) {
    actions.unshift({
      id: "share",
      label: tc("share"),
      icon: "square.and.arrow.up",
      onPress: onShare,
    });
  }
  return { actions, pending: block.isPending };
}

/**
 * The same actions as a system bar menu, for screens with a native header:
 * on iOS 26 it is a Liquid Glass bar button like the system back button.
 */
export function ContentHeaderMenu(props: {
  target: ContentTarget;
  onHidden?: () => void;
  onShare?: () => void;
}) {
  return Platform.OS === "android" ? (
    <Stack.Screen options={{ headerRight: () => <ContentMenu {...props} /> }} />
  ) : (
    <NativeContentHeaderMenu {...props} />
  );
}

function NativeContentHeaderMenu({
  target,
  onHidden,
  onShare,
}: Parameters<typeof ContentHeaderMenu>[0]) {
  const tu = useTranslations("safetyUi");
  const { actions } = useContentActions(target, onHidden, onShare);
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu
        icon="ellipsis"
        accessibilityLabel={tu("menuLabel")}
        title={tu("menuLabel")}
      >
        {actions.map((action) => (
          <Stack.Toolbar.MenuAction
            key={action.id}
            icon={action.icon}
            destructive={action.destructive}
            onPress={action.onPress}
          >
            {action.label}
          </Stack.Toolbar.MenuAction>
        ))}
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
}

/**
 * The "more" control on content someone else wrote: report it, or hide its
 * author. Actions require membership; signed out, they open sign-in first.
 * Hiding an author asks for confirmation, then `onHidden` leaves content that has
 * just disappeared from the person's own views.
 *
 * It is drawn like `IconButton`: a fixed circle (44 on iOS, 48 on Android)
 * with an ink "..." glyph, on glass (`glass`, as `NavButton`), on a floating
 * card (`floating`) or on the quiet grey disc of a row's other buttons.
 */
export function ContentMenu({
  target,
  onHidden,
  onShare,
  variant = "plain",
  size,
  tile,
}: {
  target: ContentTarget;
  onHidden?: () => void;
  /** Adds a Share row first: the post menu of a case. */
  onShare?: () => void;
  variant?: IconButtonProps["variant"];
  size?: number;
  /**
   * Drawn as a labelled action tile ("Más" in the map sheet) that opens the
   * menu from anywhere on it; `style` is the tile's own shape and fill.
   */
  tile?: { label: string; style: StyleProp<ViewStyle> };
}) {
  const tu = useTranslations("safetyUi");
  const { colors, scheme } = useTheme();
  const { actions, pending } = useContentActions(target, onHidden, onShare);
  const [open, setOpen] = useState(false);
  if (tile) {
    return <ContentMenuTile {...tile} actions={actions} pending={pending} />;
  }
  const controlSize = Math.max(size ?? 44, Platform.OS === "android" ? 48 : 44);
  const circle = {
    width: controlSize,
    height: controlSize,
    borderRadius: controlSize / 2,
    alignItems: "center",
    justifyContent: "center",
  } as const;
  if (Platform.OS === "ios") {
    const menu = (
      <Host matchContents colorScheme={scheme} seedColor={colors.text}>
        <Menu
          label={
            <Label
              title={tu("menuLabel")}
              systemImage="ellipsis"
              modifiers={[
                labelStyle("iconOnly"),
                frame({ width: controlSize, height: controlSize }),
              ]}
            />
          }
          testID="content-menu"
          modifiers={[
            buttonStyle("borderless"),
            buttonBorderShape("circle"),
            disabled(pending),
          ]}
        >
          {actions.map((action) => (
            <NativeButton
              key={action.id}
              label={action.label}
              systemImage={action.icon}
              role={action.destructive ? "destructive" : undefined}
              onPress={action.onPress}
            />
          ))}
        </Menu>
      </Host>
    );
    if (variant === "glass") {
      return (
        <GlassSurface shape="circle" interactive style={circle}>
          {menu}
        </GlassSurface>
      );
    }
    return (
      <View
        style={[
          circle,
          variant === "floating"
            ? [floating(scheme), { backgroundColor: colors.card }]
            : { backgroundColor: colors.paper3 },
        ]}
      >
        {menu}
      </View>
    );
  }
  // Compose's menu is controlled: the circle opens it, a pick or a tap outside closes it.
  return (
    <ComposeHost matchContents colorScheme={scheme} seedColor={colors.text}>
      <DropdownMenu expanded={open} onDismissRequest={() => setOpen(false)}>
        <DropdownMenu.Trigger>
          <RNHostView matchContents>
            <Pressable
              testID="content-menu"
              accessibilityRole="button"
              accessibilityLabel={tu("menuLabel")}
              onPress={() => setOpen(true)}
              style={[
                circle,
                variant === "glass" || variant === "floating"
                  ? [floating(scheme), { backgroundColor: colors.card }]
                  : { backgroundColor: colors.paper3 },
              ]}
            >
              <Icon name="ellipsis" size={22} color="text" />
            </Pressable>
          </RNHostView>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          <DropdownItems
            actions={actions}
            pending={pending}
            onClose={() => setOpen(false)}
          />
        </DropdownMenu.Items>
      </DropdownMenu>
    </ComposeHost>
  );
}

function DropdownItems({
  actions,
  pending,
  onClose,
}: {
  actions: MenuAction[];
  pending: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return actions.map((action) => (
    <DropdownMenuItem
      key={action.id}
      enabled={action.id === "share" || !pending}
      elementColors={
        action.destructive ? { textColor: colors.danger } : undefined
      }
      onClick={() => {
        onClose();
        action.onPress();
      }}
    >
      <DropdownMenuItem.Text>
        <ComposeText>{action.label}</ComposeText>
      </DropdownMenuItem.Text>
    </DropdownMenuItem>
  ));
}

/** Matches `ActionTile` in `places/place-sections.tsx`: a 22 glyph over a 14 pt word. */
const TILE_GLYPH = 22;
const TILE_TEXT = 14;

function ContentMenuTile({
  label,
  style,
  actions,
  pending,
}: {
  label: string;
  style: StyleProp<ViewStyle>;
  actions: MenuAction[];
  pending: boolean;
}) {
  const tu = useTranslations("safetyUi");
  const { colors, scheme } = useTheme();
  // Android's menu anchors to a hosted view of a known size: the tile's own.
  const [box, setBox] = useState<{ width: number; height: number }>();
  const [open, setOpen] = useState(false);
  const face = (
    <View
      pointerEvents="none"
      style={[styles.tileFace, box]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name="ellipsis" size={TILE_GLYPH} color="text" weight="semibold" />
      <Text
        variant="callout"
        weight="600"
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
    </View>
  );

  if (Platform.OS === "ios") {
    return (
      <View style={style}>
        <Host colorScheme={scheme} style={StyleSheet.absoluteFill}>
          <Menu
            testID="content-menu"
            label={
              <VStack
                spacing={4}
                modifiers={[
                  frame({ maxWidth: 10000, maxHeight: 10000 }),
                  contentShape(shapes.rectangle()),
                ]}
              >
                <Image
                  systemName="ellipsis"
                  size={TILE_GLYPH}
                  color={colors.text}
                />
                <NativeText
                  modifiers={[
                    font({ size: TILE_TEXT, weight: "semibold" }),
                    foregroundStyle(colors.text),
                    lineLimit(1),
                  ]}
                >
                  {label}
                </NativeText>
              </VStack>
            }
            modifiers={[
              menuStyle("button"),
              buttonStyle("plain"),
              menuIndicator("hidden"),
              accessibilityLabel(tu("menuLabel")),
              disabled(pending),
            ]}
          >
            {actions.map((action) => (
              <NativeButton
                key={action.id}
                label={action.label}
                systemImage={action.icon}
                role={action.destructive ? "destructive" : undefined}
                onPress={action.onPress}
              />
            ))}
          </Menu>
        </Host>
      </View>
    );
  }

  return (
    <View
      style={style}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setBox((now) =>
          now && Math.abs(now.width - width) < 0.5 && now.height === height
            ? now
            : { width, height },
        );
      }}
    >
      {box ? (
        <ComposeHost
          matchContents
          colorScheme={scheme}
          seedColor={colors.text}
          style={styles.tileHost}
        >
          <DropdownMenu expanded={open} onDismissRequest={() => setOpen(false)}>
            <DropdownMenu.Trigger>
              <RNHostView matchContents>
                <Pressable
                  testID="content-menu"
                  accessibilityRole="button"
                  accessibilityLabel={tu("menuLabel")}
                  onPress={() => setOpen(true)}
                >
                  {face}
                </Pressable>
              </RNHostView>
            </DropdownMenu.Trigger>
            <DropdownMenu.Items>
              <DropdownItems
                actions={actions}
                pending={pending}
                onClose={() => setOpen(false)}
              />
            </DropdownMenu.Items>
          </DropdownMenu>
        </ComposeHost>
      ) : (
        face
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tileFace: { alignItems: "center", justifyContent: "center", gap: 4 },
  tileHost: { position: "absolute", top: 0, left: 0 },
});
