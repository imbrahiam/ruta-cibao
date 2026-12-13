import {
  Host as ComposeHost,
  Text as ComposeText,
  DropdownMenu,
  DropdownMenuItem,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import { Host, Label, Menu, Button as NativeButton } from "@expo/ui/swift-ui";
import {
  buttonBorderShape,
  buttonStyle,
  disabled,
  frame,
  labelStyle,
} from "@expo/ui/swift-ui/modifiers";
import type { ContentTarget } from "@ruta/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { Platform, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { askConfirm } from "@/ui/confirm";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { GlassSurface, type IconButtonProps, OVER_PHOTO } from "@/ui/surfaces";
import { floating, TOUCH, useTheme } from "@/ui/theme";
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
      askConfirm({
        title: t("block.title"),
        message: t("block.body"),
        confirmLabel: t("block.confirm"),
        cancelLabel: tc("cancel"),
        destructive: true,
        onConfirm: () => block.mutate({ requestId: requestId(), target }),
      }),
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
  /** Over a photo: Android's disc turns dark with a white glyph. */
  overPhoto?: boolean;
  /**
   * iOS: from `useHeaderButtonTint`, a prominent item filled with this tint
   * and a white glyph, so it reads on a photo or a dark panel in both schemes.
   */
  tint?: string;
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
  tint,
}: Parameters<typeof ContentHeaderMenu>[0]) {
  const tu = useTranslations("safetyUi");
  const { actions, pending } = useContentActions(target, onHidden, onShare);
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu
        icon="ellipsis"
        variant={tint ? "prominent" : undefined}
        tintColor={tint}
        accessibilityLabel={tu("menuLabel")}
        title={tu("menuLabel")}
      >
        {actions.map((action) => (
          <Stack.Toolbar.MenuAction
            key={action.id}
            icon={action.icon}
            destructive={action.destructive}
            disabled={pending && action.id !== "share"}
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
  overPhoto,
}: {
  target: ContentTarget;
  onHidden?: () => void;
  /** Adds a Share row first: the post menu of a case. */
  onShare?: () => void;
  variant?: IconButtonProps["variant"];
  size?: number;
  /** On a photo: a dark disc under a white glyph (Android's floating disc). */
  overPhoto?: boolean;
}) {
  const tu = useTranslations("safetyUi");
  const { colors, scheme } = useTheme();
  const { actions, pending } = useContentActions(target, onHidden, onShare);
  const [open, setOpen] = useState(false);
  const controlSize = Math.max(size ?? TOUCH, TOUCH);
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
      <DropdownMenu
        expanded={open}
        onDismissRequest={() => setOpen(false)}
        color={colors.card}
      >
        <DropdownMenu.Trigger>
          <RNHostView matchContents>
            <PressableScale
              testID="content-menu"
              accessibilityRole="button"
              accessibilityLabel={tu("menuLabel")}
              accessibilityState={{ expanded: open, busy: pending }}
              disabled={pending}
              onPress={() => setOpen(true)}
              style={[
                circle,
                overPhoto
                  ? [floating(scheme), { backgroundColor: OVER_PHOTO.tint }]
                  : variant === "glass" || variant === "floating"
                    ? [floating(scheme), { backgroundColor: colors.card }]
                    : { backgroundColor: colors.paper3 },
              ]}
            >
              <Icon
                name="ellipsis"
                size={Math.round(controlSize * 0.45)}
                color={overPhoto ? OVER_PHOTO.glyph : "text"}
              />
            </PressableScale>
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
        action.destructive
          ? { textColor: colors.dangerInk }
          : { textColor: colors.text }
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
