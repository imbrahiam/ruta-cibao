import { editPhoneInput } from "@ruta/shared/phone";
import { useCallback, useRef, useState } from "react";
import type { TextInputSelectionChangeEvent } from "react-native";

type Selection = { start: number; end: number };

/**
 * State for a phone field that formats as `(809) 555-1234` and keeps the caret
 * where the person is typing, so editing the middle of a number or backspacing
 * over punctuation behaves like the native field (`editPhoneInput`).
 */
export function usePhoneInput() {
  const [value, setValue] = useState("");
  const [selection, setSelection] = useState<Selection | undefined>();
  const caret = useRef(0);

  const onChangeText = useCallback(
    (text: string) => {
      const delta = text.length - value.length;
      const guess = Math.max(0, Math.min(text.length, caret.current + delta));
      const next = editPhoneInput(
        value,
        text,
        guess,
        delta < 0 ? "backward" : undefined,
      );
      setValue(next.value);
      caret.current = next.caret;
      // Only steer the caret when it is not simply at the end.
      setSelection(
        next.caret === next.value.length
          ? undefined
          : { start: next.caret, end: next.caret },
      );
    },
    [value],
  );

  const onSelectionChange = useCallback(
    (event: TextInputSelectionChangeEvent) => {
      caret.current = event.nativeEvent.selection.end;
      setSelection(undefined);
    },
    [],
  );

  return { value, selection, onChangeText, onSelectionChange };
}
