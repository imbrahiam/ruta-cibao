import { formatPhoneInput, isCompletePhone } from "@ruta/shared/phone";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import {
  FormScreen,
  useDiscardGuard,
} from "@/features/contributions/form-screen";
import { useFormDraft } from "@/features/offline/drafts";
import { describeProblem } from "@/features/offline/transport";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { Field } from "@/ui/field";
import { Text } from "@/ui/text";
import { useToast } from "@/ui/toast";

type ClaimDraft = {
  evidence: string;
  phone: string;
  whatsapp: string;
  hours: string;
};

const BLANK: ClaimDraft = { evidence: "", phone: "", whatsapp: "", hours: "" };

/** "This business is mine": evidence and the contact the owner wants shown. */
export default function ClaimBusinessScreen() {
  const { placeId, name } = useLocalSearchParams<{
    placeId: string;
    name: string;
  }>();
  const t = useTranslations("place");
  const tc = useTranslations("common");
  const tm = useTranslations("contribute.missing");
  const toast = useToast();
  const queryClient = useQueryClient();
  const id = useMemo(() => requestId(), []);
  const draft = useFormDraft<ClaimDraft>(`claim:${placeId}`, BLANK);
  const { evidence, phone, whatsapp, hours } = draft.value;
  const edit = (key: keyof ClaimDraft) => (next: string) =>
    draft.set((value) => ({ ...value, [key]: next }));
  // The server refuses a half-typed number: say so on the field at send.
  const phoneInvalid = phone !== "" && !isCompletePhone(phone);
  const whatsappInvalid = whatsapp !== "" && !isCompletePhone(whatsapp);
  const [checked, setChecked] = useState(false);

  const claim = useMutation(
    orpc.businesses.claim.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: orpc.businesses.claimState.key(),
        });
        draft.clear();
        guard.release();
        toast.show({ title: t("claimSent"), body: t("claimSentBody") });
        router.back();
      },
      onError: async (error) => {
        const copy = await describeProblem(error);
        toast.show({
          title: tc(copy.title),
          body: tc(copy.body),
          tone: "error",
        });
      },
    }),
  );

  const dirty = [evidence, phone, whatsapp, hours].some(
    (text) => text.trim().length > 0,
  );
  const guard = useDiscardGuard(dirty && !claim.isPending, draft.discard);

  return (
    <FormScreen
      title={t("claimTitle")}
      lead={t("claimLede")}
      submit={t("claimSubmit")}
      submitIcon="send"
      sending={claim.isPending}
      enabled={evidence.trim().length >= 20}
      missing={evidence.trim().length < 20 ? [tm("evidence")] : undefined}
      onPullToDismiss={guard.ask}
      onSend={() => {
        if (phoneInvalid || whatsappInvalid) {
          setChecked(true);
          return;
        }
        claim.mutate({
          requestId: id,
          placeId,
          evidence: evidence.trim(),
          contactPhone: phone,
          whatsapp,
          openingHours: hours.trim() || undefined,
        });
      }}
      draft={{
        restored: draft.restored,
        value: draft.value,
        onRestart: draft.discard,
      }}
    >
      {name ? <Text variant="heading">{name}</Text> : null}
      <Field
        label={t("claimEvidence")}
        helper={t("claimEvidenceHelper")}
        value={evidence}
        onChangeText={edit("evidence")}
        multiline
        maxLength={600}
      />
      <Field
        label={t("claimPhone")}
        helper={tc("optional")}
        error={checked && phoneInvalid ? t("businessPhoneInvalid") : undefined}
        prefix="+1"
        keyboardType="phone-pad"
        value={phone}
        onChangeText={(text) => edit("phone")(formatPhoneInput(text))}
      />
      <Field
        label={t("whatsapp")}
        helper={tc("optional")}
        error={
          checked && whatsappInvalid ? t("businessPhoneInvalid") : undefined
        }
        prefix="+1"
        keyboardType="phone-pad"
        value={whatsapp}
        onChangeText={(text) => edit("whatsapp")(formatPhoneInput(text))}
      />
      <Field
        label={t("hours")}
        helper={t("hoursHelper")}
        value={hours}
        onChangeText={edit("hours")}
        maxLength={240}
      />
    </FormScreen>
  );
}
