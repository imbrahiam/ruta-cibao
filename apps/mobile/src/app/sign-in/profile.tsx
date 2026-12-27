import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard } from "react-native";
import { useTranslations } from "use-intl";
import { closeSignIn, useMe } from "@/features/auth/session";
import { describeProblem } from "@/features/offline/transport";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { queryState } from "@/lib/query";
import { ActionBar, PillButton } from "@/ui/button";
import { Field, FieldMessage } from "@/ui/field";
import { FormStep } from "@/ui/form-step";
import { NativePicker } from "@/ui/native-picker";
import { ErrorStateView, Skeleton } from "@/ui/states";
import { radius } from "@/ui/theme";
import { useToast } from "@/ui/toast";

/**
 * The blocking name step: a member with a blank display name cannot go on
 * until they save one. A second step asks for the municipality (consultations
 * need it) unless the member already has one. There is no skip and no
 * swipe-to-dismiss; the way out is saving, or losing the session.
 */
export default function ProfileStep() {
  const t = useTranslations("signIn");
  const tp = useTranslations("profile");
  const tc = useTranslations("common");
  const toast = useToast();
  const queryClient = useQueryClient();
  const { me, isPending } = useMe();
  // One request id per profile as sent: a resend after no answer reuses it,
  // an edited name or town goes as a new request.
  const attempt = useRef<{ id: string; content: string } | null>(null);
  const municipalities = useQuery(orpc.municipalities.list.queryOptions());
  // Offline with nothing kept the list waits for the network: say so.
  const townsState = queryState(municipalities);
  const [step, setStep] = useState<"name" | "town">("name");
  const [name, setName] = useState("");
  const [town, setTown] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = useMutation(
    orpc.me.updateProfile.mutationOptions({
      // Offline the default would park the save, spinner and all, until the
      // signal returns: it must fail now and say so.
      networkMode: "always",
      onSuccess: (_result, input) => {
        // The name gate and the wish resumed on close read the cached viewer:
        // it must carry the new name before the modal goes, not after a refetch.
        queryClient.setQueryData(orpc.me.get.queryKey(), (current) =>
          current?.kind === "member"
            ? {
                ...current,
                displayName: input.displayName,
                // The input may omit it (the server stores null then).
                municipalityId: input.municipalityId ?? null,
              }
            : current,
        );
        queryClient.invalidateQueries({ queryKey: orpc.me.get.key() });
        toast.show({ title: t("welcome") });
        setSaved(true);
      },
      onError: async (caught) =>
        setError(tc((await describeProblem(caught)).body)),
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
  const needsTown = !me?.municipalityId;
  const onTown = step === "town";
  const submit = () => {
    if (displayName.length < 2) return setError(tp("nameError"));
    setError(null);
    if (needsTown && !onTown) return setStep("town");
    if (needsTown && !town) return;
    const municipalityId = me?.municipalityId ?? town;
    const content = JSON.stringify([displayName, municipalityId]);
    if (attempt.current?.content !== content) {
      attempt.current = { id: requestId(), content };
    }
    save.mutate({
      requestId: attempt.current.id,
      displayName,
      municipalityId,
    });
  };

  return (
    <FormStep
      title={onTown ? t("municipalityTitle") : t("nameTitle")}
      lead={onTown ? t("municipalityLede") : tp("welcomeLede")}
      exit="back"
      onExit={onTown ? () => setStep("name") : undefined}
      step={needsTown ? (onTown ? 2 : 1) : undefined}
      total={needsTown ? 2 : undefined}
      busy={save.isPending}
      missing={
        onTown
          ? town
            ? []
            : [tp("municipality")]
          : displayName.length >= 2
            ? []
            : [tp("name")]
      }
      actions={
        <ActionBar>
          <PillButton
            testID="profile-save"
            label={
              save.isError && error
                ? tc("retry")
                : needsTown && !onTown
                  ? tc("continue")
                  : tc("save")
            }
            onPress={submit}
            disabled={displayName.length < 2 || (onTown && !town)}
          />
        </ActionBar>
      }
    >
      <BlockBack blocked={!saved} />
      {onTown ? (
        <>
          {townsState === "loading" ? (
            <Skeleton height={52} rounded={radius.field} />
          ) : (
            <NativePicker
              label={tp("municipality")}
              placeholder={tc("choose")}
              value={town}
              options={(municipalities.data ?? []).map((item) => ({
                value: item.id,
                label: item.name,
              }))}
              onChange={(value) => {
                Keyboard.dismiss();
                setTown(value);
                if (error) setError(null);
              }}
              testID="profile-municipality"
            />
          )}
          {townsState === "error" || townsState === "offline" ? (
            <ErrorStateView
              layout="inline"
              error={municipalities.error ?? undefined}
              offline={townsState === "offline"}
              onRetry={() => void municipalities.refetch()}
            />
          ) : null}
          {error ? <FieldMessage live="assertive">{error}</FieldMessage> : null}
        </>
      ) : (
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
      )}
    </FormStep>
  );
}

function BlockBack({ blocked }: { blocked: boolean }) {
  usePreventRemove(blocked, () => undefined);
  return null;
}
