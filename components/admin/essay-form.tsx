"use client";

import { useEffect, useSyncExternalStore } from "react";
import { saveJournal } from "@/app/admin/actions";
import { fieldClass, primaryButton } from "@/components/ui/forms";
import { JOURNAL_DRAFT_STORAGE } from "@/lib/desk-helpers";

export interface EssayRow {
  id: string;
  slug: string;
  category: string;
  title: string;
  excerpt: string;
  body: string;
  read_minutes: number;
  image_url: string;
  image_alt: string;
  published: boolean;
}

export interface EssayFormDraft {
  id?: string;
  slug?: string;
  category?: string;
  title?: string;
  excerpt?: string;
  body?: string;
  readMinutes?: string;
  imageUrl?: string;
  imageAlt?: string;
  published?: boolean;
  editKey?: string;
}

function subscribeNoop() {
  return () => {};
}

function readStoredEssayDraft(editKey: string, restoreStored: boolean, hasServerDraft: boolean): string | null {
  if (!restoreStored || hasServerDraft) {
    return null;
  }
  try {
    const raw = sessionStorage.getItem(JOURNAL_DRAFT_STORAGE);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as EssayFormDraft;
    if (parsed.editKey !== editKey) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export function EssayForm({
  post,
  draft,
  restoreStored = false,
}: {
  post?: EssayRow;
  draft?: EssayFormDraft | null;
  /** True when returning from a failed save (notice present). */
  restoreStored?: boolean;
}) {
  const editKey = post?.id ?? "new";
  const hasServerDraft = Boolean(draft);
  const storedRaw = useSyncExternalStore(
    subscribeNoop,
    () => readStoredEssayDraft(editKey, restoreStored, hasServerDraft),
    () => null,
  );
  const stored = storedRaw ? (JSON.parse(storedRaw) as EssayFormDraft) : null;

  useEffect(() => {
    if (!storedRaw) {
      return;
    }
    try {
      sessionStorage.removeItem(JOURNAL_DRAFT_STORAGE);
    } catch {
      /* ignore */
    }
  }, [storedRaw]);

  const values = draft ?? stored;

  return (
    <form
      action={saveJournal}
      className="grid gap-3"
      onSubmit={(event) => {
        const form = event.currentTarget;
        const data = new FormData(form);
        const payload: EssayFormDraft = {
          editKey,
          id: String(data.get("id") ?? ""),
          slug: String(data.get("slug") ?? ""),
          category: String(data.get("category") ?? ""),
          title: String(data.get("title") ?? ""),
          excerpt: String(data.get("excerpt") ?? ""),
          body: String(data.get("body") ?? ""),
          readMinutes: String(data.get("readMinutes") ?? ""),
          imageUrl: String(data.get("imageUrl") ?? ""),
          imageAlt: String(data.get("imageAlt") ?? ""),
          published: data.get("published") === "on",
        };
        try {
          sessionStorage.setItem(JOURNAL_DRAFT_STORAGE, JSON.stringify(payload));
        } catch {
          /* quota */
        }
      }}
    >
      {post ? <input type="hidden" name="id" value={post.id} /> : null}
      <input name="title" required defaultValue={values?.title ?? post?.title} placeholder="Title" className={fieldClass} />
      <input name="slug" required defaultValue={values?.slug ?? post?.slug} placeholder="slug" className={fieldClass} />
      <input name="category" required defaultValue={values?.category ?? post?.category} placeholder="Category" className={fieldClass} />
      <input
        name="readMinutes"
        type="number"
        min={1}
        required
        defaultValue={values?.readMinutes ?? String(post?.read_minutes ?? 4)}
        className={fieldClass}
      />
      <textarea name="excerpt" required defaultValue={values?.excerpt ?? post?.excerpt} rows={2} className={fieldClass} />
      <textarea name="body" required defaultValue={values?.body ?? post?.body} rows={8} className={fieldClass} />
      <input
        name="imageUrl"
        type="url"
        required
        defaultValue={values?.imageUrl ?? post?.image_url}
        placeholder="Image URL"
        className={fieldClass}
      />
      <input
        name="imageAlt"
        required
        defaultValue={values?.imageAlt ?? post?.image_alt}
        placeholder="Image description"
        className={fieldClass}
      />
      <label className="flex items-center gap-2 font-body text-body">
        <input type="checkbox" name="published" defaultChecked={values?.published ?? post?.published ?? false} />
        Published
      </label>
      <button className={primaryButton}>Save</button>
    </form>
  );
}
