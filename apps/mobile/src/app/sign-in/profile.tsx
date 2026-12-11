import { useMutation, useQueryClient } from "@tanstack/react-query";
import { usePreventRemove } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslations } from "use-intl";
import { AuthStep } from "@/features/auth/auth-step";
import { closeSignIn, useMe } from "@/features/auth/session";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { useToast } from "@/ui/toast";

/**
 * The blocking name step: a member with a blank display name cannot go on
 * until they save one. There is no skip and no swipe-to-dismiss; the way out
 * is saving, or losing the session.
 */
export default function ProfileStep() {
  const t = useTranslations("signIn");
  const tp = useTranslations("profile");
  const tc = useTranslations("common");
  const toast = useToast();
  const queryClient = useQueryClient();
  const { me, isPending } = useMe();
  const [id] = useState(requestId);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = useMutation(
    orpc.me.updateProfile.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: orpc.me.get.key() });
        toast.show({ title: tp("saved") });
        setSaved(true);
      },
      onError: () => setError(tc("errorBody")),
    }),
  );

  useEffect(() => {
    if (saved) closeSignIn();
  }, [saved]);

  // Signed out underneath us (expired session, sign-out): nothing to name.
  useEffect(() => {
    if (!isPending && me?.kind !== "member") closeSignIn();
  }, [isPending, me]);

  const displayName = name.trim();
  const submit = () => {
    if (displayName.length < 2) return setError(tp("nameError"));
    setError(null);
    save.mutate({
      requestId: id,
      displayName,
      municipalityId: me?.municipalityId ?? null,
    });
  };

  return (
    <AuthStep
      title={t("nameTitle")}
      lead={tp("welcomeLede")}
      busy={save.isPending}
      actions={
        <ActionBar>
          <PillButton
            testID="profile-save"
            label={tc("continue")}
            onPress={submit}
            disabled={displayName.length < 2}
          />
        </ActionBar>
      }
    >
      <BlockBack blocked={!saved} />
      <Field
        label={tp("name")}
        helper={tp("nameHelper")}
        error={error ?? undefined}
        value={name}
        onChangeText={(next) => {
          setName(next);
          if (error) setError(null);
        }}
        maxLength={80}
        autoCapitalize="words"
        textContentType="name"
        autoComplete="name"
        returnKeyType="done"
        autoFocus
        onSubmitEditing={submit}
        testID="profile-name"
      />
    </AuthStep>
  );
}

function BlockBack({ blocked }: { blocked: boolean }) {
  usePreventRemove(blocked, () => undefined);
  return null;
}
