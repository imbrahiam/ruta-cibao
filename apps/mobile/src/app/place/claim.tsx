import { formatPhoneInput, isCompletePhone } from "@ruta/shared/phone";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import {
  type FormFailure,
  FormScreen,
  useDiscardGuard,
} from "@/features/contributions/form-screen";
import { useFormDraft } from "@/features/offline/drafts";
import { transportProblem } from "@/features/offline/transport";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { Field, type TextInputHandle } from "@/ui/field";
import { ActivityRow, RowGroup } from "@/ui/list";
import { PlaceThumb } from "@/ui/place-thumb";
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
  const { placeId, name, icon, color, category } = useLocalSearchParams<{
    placeId: string;
    name: string;
    icon?: string;
    color?: string;
    category?: string;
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
  const [problem, setProblem] = useState<
    "offline" | "serverDown" | "error" | null
  >(null);
  const phoneField = useRef<TextInputHandle>(null);
  const whatsappField = useRef<TextInputHandle>(null);

  const claim = useMutation(
    orpc.businesses.claim.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: orpc.businesses.claimState.key(),
        });
        draft.clear();
        guard.release();
        setProblem(null);
        toast.show({ title: t("claimSent"), body: t("claimSentBody") });
        router.back();
      },
      onError: async (error) => {
        setProblem((await transportProblem(error)) ?? "error");
      },
    }),
  );

  const dirty = [evidence, phone, whatsapp, hours].some(
    (text) => text.trim().length > 0,
  );
  const guard = useDiscardGuard(dirty && !claim.isPending, draft.discard);
  // The line above the pill says why it did not go; the pill reads "Reintentar".
  const failure: FormFailure | null = !problem
    ? null
    : problem === "offline"
      ? { icon: "wifiOff", tone: "offline", title: tc("offline"), retry: true }
      : problem === "serverDown"
        ? {
            icon: "cloudAlert",
            tone: "warning",
            title: tc("serverDown"),
            body: tc("serverDownBody"),
            retry: true,
          }
        : {
            icon: "alertCircle",
            tone: "danger",
            title: tc("errorTitle"),
            body: tc("errorBody"),
            retry: true,
          };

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
        setProblem(null);
        if (phoneInvalid || whatsappInvalid) {
          setChecked(true);
          // Take the person to the first number that needs fixing.
          (phoneInvalid ? phoneField : whatsappField).current?.focus();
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
      failure={failure}
      draft={{
        restored: draft.restored,
        value: draft.value,
        onRestart: draft.discard,
      }}
    >
      {name ? (
        <RowGroup>
          <ActivityRow
            title={name}
            meta={category}
            leading={<PlaceThumb icon={icon ?? null} color={color} size={48} />}
            testID="claim-place"
          />
        </RowGroup>
      ) : null}
      <Field
        label={t("claimEvidence")}
        helper={t("claimEvidenceHelper")}
        value={evidence}
        onChangeText={edit("evidence")}
        multiline
        maxLength={600}
        testID="claim-evidence"
      />
      <Field
        label={t("claimPhone")}
        helper={tc("optional")}
        error={checked && phoneInvalid ? t("businessPhoneInvalid") : undefined}
        ref={phoneField}
        testID="claim-phone"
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
        ref={whatsappField}
        testID="claim-whatsapp"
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
        testID="claim-hours"
      />
    </FormScreen>
  );
}
