import type { Href } from "expo-router";
import { useTranslations } from "use-intl";
import { Row, RowGroup } from "@/ui/list";
import { CONTRIBUTE_OPTIONS, KIND_TONE } from "./status";

/**
 * The three ways to contribute as one card of rows: the contribute sheet and
 * the Aportes page draw the same options. `idPrefix` keeps their test ids
 * apart (`contribute-place` in the sheet, `contributions-place` on the page).
 */
export function ContributeOptions({
  idPrefix,
  onPick,
}: {
  idPrefix: "contribute" | "contributions";
  onPick: (href: Href) => void;
}) {
  const t = useTranslations("contributions");
  return (
    <RowGroup>
      {CONTRIBUTE_OPTIONS.map((option) => (
        <Row
          key={option.key}
          testID={`${idPrefix}-${option.key}`}
          icon={option.icon}
          tone={KIND_TONE[option.key]}
          title={t(option.title)}
          subtitle={t(option.body)}
          onPress={() => onPick(option.href)}
        />
      ))}
    </RowGroup>
  );
}
