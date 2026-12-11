import { formatPhoneInput } from "@ruta/shared/phone";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { useTranslations } from "use-intl";
import {
  FormScreen,
  useDiscardGuard,
} from "@/features/contributions/form-screen";
import { useFormDraft } from "@/features/offline/drafts";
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
  const toast = useToast();
  const queryClient = useQueryClient();
  const id = useMemo(() => requestId(), []);
  const draft = useFormDraft<ClaimDraft>(`claim:${placeId}`, BLANK);
  const { evidence, phone, whatsapp, hours } = draft.value;
  const edit = (key: keyof ClaimDraft) => (next: string) =>
    draft.set((value) => ({ ...value, [key]: next }));

  const claim = useMutation(
    orpc.businesses.claim.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: orpc.businesses.claimState.key(),
        });
        draft.clear();
        release();
        toast.show({ title: t("claimSent"), body: t("claimSentBody") });
        router.back();
      },
      onError: () =>
        toast.show({
          title: tc("errorTitle"),
          body: tc("errorBody"),
          tone: "error",
        }),
    }),
  );

  const dirty = [evidence, phone, whatsapp, hours].some(
    (text) => text.trim().length > 0,
  );
  const release = useDiscardGuard(dirty && !claim.isPending, draft.discard);

  return (
    <FormScreen
      title={t("claimTitle")}
      lead={t("claimLede")}
      submit={t("claimSubmit")}
      submitIcon="send"
      sending={claim.isPending}
      enabled={evidence.trim().length >= 20}
      onSend={() =>
        claim.mutate({
          requestId: id,
          placeId,
          evidence: evidence.trim(),
          contactPhone: phone,
          whatsapp,
          openingHours: hours.trim() || undefined,
        })
      }
      draft={{ restored: draft.restored, onRestart: draft.discard }}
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
        prefix="+1"
        keyboardType="phone-pad"
        value={phone}
        onChangeText={(text) => edit("phone")(formatPhoneInput(text))}
      />
      <Field
        label={t("whatsapp")}
        helper={tc("optional")}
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
