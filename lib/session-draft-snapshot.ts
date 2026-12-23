/**
 * Client-only helpers for restoring oversized desk drafts from sessionStorage
 * via useSyncExternalStore. Snapshots are cached per storage+edit key so
 * getSnapshot keeps returning the same string reference after the key is
 * removed during the same mount. The cache outlives a single form open —
 * forget the entry when the draft is saved or intentionally cleared so a
 * later reopen of the same row cannot restore a stale snapshot.
 */

const snapshotCache = new Map<string, string | null>();

export function subscribeSessionDraftNoop(): () => void {
  return () => {};
}

export function getServerSessionDraftSnapshot(): null {
  return null;
}

function cacheKey(storageKey: string, editKey: string): string {
  return `${storageKey}\0${editKey}`;
}

/**
 * Read (or reuse) a stable sessionStorage snapshot for this edit key.
 * Live storage wins when present; after removeItem, the cached string remains
 * until forgetSessionDraftSnapshot (or forgetSessionDraftStorage) runs.
 * Repeated calls with unchanged data return the same string reference.
 */
export function getSessionDraftSnapshot(storageKey: string, editKey: string, enabled: boolean): string | null {
  if (!enabled) {
    return null;
  }
  const key = cacheKey(storageKey, editKey);
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as { editKey?: string };
      if (parsed.editKey === editKey) {
        const previous = snapshotCache.get(key);
        if (previous === raw) {
          return previous;
        }
        snapshotCache.set(key, raw);
        return raw;
      }
    }
  } catch {
    /* fall through to cache */
  }
  if (snapshotCache.has(key)) {
    return snapshotCache.get(key) ?? null;
  }
  snapshotCache.set(key, null);
  return null;
}

/** Drop the storage key only; cached getSnapshot values stay for this mount. */
export function clearSessionDraftStorage(storageKey: string): void {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    /* ignore */
  }
}

/** Drop one cached snapshot so a later form open cannot restore it. */
export function forgetSessionDraftSnapshot(storageKey: string, editKey: string): void {
  snapshotCache.delete(cacheKey(storageKey, editKey));
}

/** Drop every cached snapshot for a storage key (e.g. ClearDeskDraft). */
export function forgetSessionDraftStorage(storageKey: string): void {
  const prefix = `${storageKey}\0`;
  for (const key of snapshotCache.keys()) {
    if (key.startsWith(prefix)) {
      snapshotCache.delete(key);
    }
  }
}
