import { File } from "expo-file-system";
import { SQLiteStorage } from "expo-sqlite/kv-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { orpc } from "@/lib/api";
import { queryClient } from "@/lib/query";

/**
 * Half-typed forms, kept on the phone so an appearance switch, the system
 * killing the app behind the camera, or a session that expires never loses
 * them. Their own key-value store: never the outbox database. Each draft
 * belongs to the member who typed it, and all of them go at sign-out and
 * account deletion.
 */
const store = new SQLiteStorage("form-drafts");

const PREFIX = "draft:";
/** Typing is written at most this often. */
const DEBOUNCE = 300;
/** A draft nobody came back to in two weeks is dropped. */
const LIFETIME = 14 * 24 * 60 * 60 * 1000;

type Envelope<T> = { version: number; savedAt: string; value: T };

/** Older than this, a draft is trimmed by `keep` (a point hours old is not where you are). */
export type DraftStale<T> = { after: number; keep: (value: T) => T };

/** The member whose drafts these are, from the last `me.get`; none when signed out. */
function owner(): string | null {
  const me = queryClient.getQueryData(orpc.me.get.queryKey());
  return me?.kind === "member" && me.userId ? me.userId : null;
}

function read<T>(
  key: string,
  version: number,
  stale: DraftStale<T> | undefined,
): T | null {
  try {
    const raw = store.getItemSync(key);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Envelope<T>;
    const age = Date.now() - Date.parse(saved.savedAt);
    if (saved.version !== version || !(age < LIFETIME)) {
      remove(key);
      return null;
    }
    const value = prune(saved.value) as T;
    return stale && age > stale.after ? stale.keep(value) : value;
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
    store.setItemSync(key, JSON.stringify(saved));
  } catch {
    // expected: a full or locked store only loses the draft, not the form.
  }
}

function remove(key: string) {
  try {
    store.removeItemSync(key);
  } catch {
    // expected: nothing to remove.
  }
}

/** Deletes the local photos a draft points at. */
function deletePhotos(value: unknown) {
  if (typeof value === "string") {
    if (!value.startsWith("file://")) return;
    try {
      const file = new File(value);
      if (file.exists) file.delete();
    } catch {
      // expected: the system may have cleared the file already.
    }
  } else if (typeof value === "object" && value !== null) {
    for (const field of Object.values(value)) deletePhotos(field);
  }
}

/**
 * Forgets every draft on the phone and the photos they held. Run at sign-out
 * and account deletion, so the next person never sees what was typed.
 */
export function clearDrafts(): void {
  try {
    for (const key of store.getAllKeysSync()) {
      const raw = store.getItemSync(key);
      if (raw) deletePhotos((JSON.parse(raw) as Envelope<unknown>).value);
    }
  } catch {
    // expected: an unreadable draft still goes with the clear below.
  }
  try {
    store.clearSync();
  } catch {
    // expected: an empty or missing store has nothing to clear.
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

/** The draft as compared with a blank form, without the `ignore`d fields. */
function shapeOf(value: unknown, ignore: readonly PropertyKey[]): string {
  if (ignore.length === 0 || typeof value !== "object" || value === null) {
    return JSON.stringify(value);
  }
  const fields: Record<PropertyKey, unknown> = { ...value };
  for (const field of ignore) delete fields[field];
  return JSON.stringify(fields);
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
 * no draft; fields in `ignore` (a request id) never count as typed work. A
 * draft is kept per member, for two weeks at most, and `stale` trims what
 * goes out of date sooner. Local photo URIs that no longer exist are dropped
 * on restore.
 */
export function useFormDraft<T>(
  key: string,
  initial: T,
  options: {
    version?: number;
    ignore?: readonly (keyof T)[];
    stale?: DraftStale<T>;
  } = {},
): FormDraft<T> {
  const version = options.version ?? 1;
  const ignore = useRef<readonly PropertyKey[]>(options.ignore ?? []);
  const shape = useCallback((value: T) => shapeOf(value, ignore.current), []);
  const blank = useRef(shape(initial));
  // Signed out there is no one to keep a draft for: the form still works.
  const [slot] = useState(() => {
    const id = owner();
    return id ? `${PREFIX}${id}:${key}` : null;
  });
  const [state, setState] = useState(() => {
    const saved = slot ? read<T>(slot, version, options.stale) : null;
    const kept = saved !== null && shape(saved) !== blank.current;
    if (slot && saved !== null && !kept) remove(slot);
    return { value: kept ? saved : initial, restored: kept };
  });
  const start = useRef(initial);
  const pending = useRef<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const next = pending.current;
    if (next === null || !slot) return;
    pending.current = null;
    if (shape(next) === blank.current) remove(slot);
    else write(slot, version, next);
  }, [slot, version, shape]);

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
    if (slot) remove(slot);
  }, [slot]);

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
