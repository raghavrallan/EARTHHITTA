// feature: session-draft-snapshot
import assert from "node:assert/strict";
import { test } from "node:test";
import { getSessionDraftSnapshot } from "../../lib/session-draft-snapshot.ts";

function installSessionStorage(): Map<string, string> {
  const store = new Map<string, string>();
  globalThis.sessionStorage = {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
    key() {
      return null;
    },
    get length() {
      return store.size;
    },
  };
  return store;
}

test("getSessionDraftSnapshot keeps the restored draft after the storage key is removed", () => {
  installSessionStorage();
  const storageKey = "eh_test_draft_restore_v1";
  const editKey = "row-restore-1";
  const raw = JSON.stringify({ editKey, name: "Mindful Herbal Tea", stock: 40 });
  sessionStorage.setItem(storageKey, raw);

  const first = getSessionDraftSnapshot(storageKey, editKey, true);
  assert.equal(first, raw);

  // Restore effect clears the raw key after the first successful read.
  sessionStorage.removeItem(storageKey);
  assert.equal(sessionStorage.getItem(storageKey), null);

  const afterRemove = getSessionDraftSnapshot(storageKey, editKey, true);
  assert.equal(afterRemove, raw);
  assert.equal(getSessionDraftSnapshot(storageKey, editKey, true), afterRemove);
  assert.equal(getSessionDraftSnapshot(storageKey, editKey, true), first);
});

test("getSessionDraftSnapshot returns null for a missing key or invalid JSON without throwing", () => {
  installSessionStorage();

  assert.doesNotThrow(() => {
    assert.equal(getSessionDraftSnapshot("eh_test_draft_missing_v1", "row-missing", true), null);
  });

  const invalidKey = "eh_test_draft_invalid_v1";
  sessionStorage.setItem(invalidKey, "{not-json");
  assert.doesNotThrow(() => {
    assert.equal(getSessionDraftSnapshot(invalidKey, "row-invalid", true), null);
  });

  assert.equal(getSessionDraftSnapshot("eh_test_draft_disabled_v1", "row-disabled", false), null);
});
