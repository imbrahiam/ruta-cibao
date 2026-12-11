import { File } from "expo-file-system";
import { SQLiteStorage } from "expo-sqlite/kv-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

/**
 * Half-typed forms, kept on the phone so an appearance switch, the system
 * killing the app behind the camera, or a session that expires never loses
 * them. Their own key-value store: never the outbox database.
 */
const store = new SQLiteStorage("form-drafts");

const PREFIX = "draft:";
/** Typing is written at most this often. */
const DEBOUNCE = 300;

type Envelope<T> = { version: number; savedAt: string; value: T };

function read<T>(key: string, version: number): T | null {
  try {
    const raw = store.getItemSync(PREFIX + key);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Envelope<T>;
    if (saved.version !== version) return null;
    return prune(saved.value) as T;
  } catch {
    // expected: an unreadable draft is dropped, the form opens empty.
    return null;
  }
}

function write<T>(key: string, version: number, value: T) {
  try {
    const saved: Envelope<T> = {
      version,
      savedAt: new Date().toISOString(),
      value,
    };
    store.setItemSync(PREFIX + key, JSON.stringify(saved));
  } catch {
    // expected: a full or locked store only loses the draft, not the form.
  }
}

function remove(key: string) {
  try {
    store.removeItemSync(PREFIX + key);
  } catch {
    // expected: nothing to remove.
  }
}

/** A local photo the system has since cleared from its cache. */
function isMissingFile(value: unknown): boolean {
  if (typeof value !== "string" || !value.startsWith("file://")) return false;
  try {
    return !new File(value).exists;
  } catch {
    return true;
  }
}

/** A photo entry whose file is gone: the URI itself, or `{ uri }`. */
function isDeadPhoto(value: unknown): boolean {
  if (isMissingFile(value)) return true;
  return (
    typeof value === "object" &&
    value !== null &&
    "uri" in value &&
    isMissingFile((value as { uri: unknown }).uri)
  );
}

/** The draft without local photos that no longer exist. */
function prune(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.filter((item) => !isDeadPhoto(item)).map(prune);
  }
  if (typeof value === "object" && value !== null) {
    const kept: Record<string, unknown> = {};
    for (const [name, field] of Object.entries(value)) {
      kept[name] = isMissingFile(field) ? null : prune(field);
    }
    return kept;
  }
  return value;
}

export type FormDraft<T> = {
  value: T;
  set: (next: T | ((prev: T) => T)) => void;
  /** A saved draft was found when the form opened ("Seguir donde lo dejaste"). */
  restored: boolean;
  /** "Empezar de nuevo": forget the draft and go back to `initial`. */
  discard: () => void;
  /** After a successful submit: forget the draft, keep what is on screen. */
  clear: () => void;
};

/**
 * Form state that survives the app being killed. `key` names the form (add an
 * id when there can be several, e.g. `place-edit:<slug>`); bump `version` when
 * the shape of `T` changes so an old draft is ignored rather than misread.
 * Changes are written 300 ms after typing stops, and at once when the app
 * goes to the background or the form closes. A form back at `initial` keeps
 * no draft. Local photo URIs that no longer exist are dropped on restore.
 */
export function useFormDraft<T>(
  key: string,
  initial: T,
  options: { version?: number } = {},
): FormDraft<T> {
  const version = options.version ?? 1;
  const [state, setState] = useState(() => {
    const saved = read<T>(key, version);
    return { value: saved ?? initial, restored: saved !== null };
  });
  const start = useRef(initial);
  const blank = useRef(JSON.stringify(initial));
  const pending = useRef<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const next = pending.current;
    if (next === null) return;
    pending.current = null;
    if (JSON.stringify(next) === blank.current) remove(key);
    else write(key, version, next);
  }, [key, version]);

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      setState((current) => {
        const value =
          typeof next === "function"
            ? (next as (prev: T) => T)(current.value)
            : next;
        pending.current = value;
        return { ...current, value };
      });
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, DEBOUNCE);
    },
    [flush],
  );

  const forget = useCallback(() => {
    clearTimeout(timer.current);
    pending.current = null;
    remove(key);
  }, [key]);

  const discard = useCallback(() => {
    forget();
    setState({ value: start.current, restored: false });
  }, [forget]);

  const clear = useCallback(() => {
    forget();
    setState((current) => ({ ...current, restored: false }));
  }, [forget]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") flush();
    });
    return () => {
      subscription.remove();
      flush();
    };
  }, [flush]);

  return {
    value: state.value,
    set,
    restored: state.restored,
    discard,
    clear,
  };
}
