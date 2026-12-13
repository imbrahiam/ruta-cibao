import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePreventRemove } from "expo-router";
import { useEffect, useState } from "react";
import { Keyboard } from "react-native";
import { useTranslations } from "use-intl";
import { closeSignIn, useMe } from "@/features/auth/session";
import { describeProblem } from "@/features/offline/transport";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { FormStep } from "@/ui/form-step";
import { NativePicker } from "@/ui/native-picker";
import { Text } from "@/ui/text";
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
  const [id] = useState(requestId);
  const municipalities = useQuery(orpc.municipalities.list.queryOptions());
  const [step, setStep] = useState<"name" | "town">("name");
  const [name, setName] = useState("");
  const [town, setTown] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [problemBody, setProblemBody] = useState<
    "errorBody" | "offlineBody" | "serverDownBody"
  >("errorBody");
  const townsError = municipalities.error;
  useEffect(() => {
    if (!townsError) return;
    void describeProblem(townsError).then((copy) => setProblemBody(copy.body));
  }, [townsError]);

  const save = useMutation(
    orpc.me.updateProfile.mutationOptions({
      // Offline the default would park the save, spinner and all, until the
      // signal returns: it must fail now and say so.
      networkMode: "always",
      onSuccess: () => {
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
    save.mutate({
      requestId: id,
      displayName,
      municipalityId: me?.municipalityId ?? town,
    });
  };

  return (
    <FormStep
      title={onTown ? t("municipalityTitle") : t("nameTitle")}
      lead={onTown ? t("municipalityLede") : tp("welcomeLede")}
      exit="back"
      onExit={onTown ? () => setStep("name") : undefined}
      busy={save.isPending}
      actions={
        <ActionBar>
          <PillButton
            testID="profile-save"
            label={tc("continue")}
            onPress={submit}
            disabled={displayName.length < 2 || (onTown && !town)}
          />
        </ActionBar>
      }
    >
      <BlockBack blocked={!saved} />
      {onTown ? (
        <>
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
          {municipalities.isError ? (
            <>
              <Text tone="danger" accessibilityLiveRegion="polite">
                {tc(problemBody)}
              </Text>
              <PillButton
                label={tc("retry")}
                icon="rotate"
                kind="quiet"
                compact
                fill={false}
                loading={municipalities.isFetching}
                onPress={() => void municipalities.refetch()}
              />
            </>
          ) : null}
          {error ? (
            <Text tone="danger" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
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
