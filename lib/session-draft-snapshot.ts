/**
 * Client-only helpers for restoring oversized desk drafts from sessionStorage
 * via useSyncExternalStore. Snapshots are cached per storage+edit key so
 * getSnapshot keeps returning the same string reference after the key is removed.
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
 * Live storage wins when present; after removeItem, the cached string remains.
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
