"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  createBotanical,
  createCraftStep,
  createEditorialPage,
  updateBotanical,
  updateCraftStep,
  updateEditorialPage,
} from "@/app/admin/content/actions";
import { fieldClass, primaryButton } from "@/components/ui/forms";
import { formatEditorialExtra } from "@/lib/content-cms";
import { CONTENT_DRAFT_STORAGE } from "@/lib/desk-helpers";
import {
  clearSessionDraftStorage,
  forgetSessionDraftSnapshot,
  getServerSessionDraftSnapshot,
  getSessionDraftSnapshot,
  subscribeSessionDraftNoop,
} from "@/lib/session-draft-snapshot";

export interface BotanicalRow {
  id: string;
  origin: string;
  name: string;
  latin: string;
  body: string;
  icon: string;
  sort_order: number;
}

export interface CraftStepRow {
  id: string;
  step_number: string;
  title: string;
  body: string;
  icon: string;
  label: string;
  sort_order: number;
}

export interface EditorialRow {
  slug: string;
  kicker: string;
  title: string;
  subtitle: string;
  body: string;
  image_url: string | null;
  image_alt: string;
  extra: unknown;
}

interface BotanicalDraft {
  editKey?: string;
  origin?: string;
  name?: string;
  latin?: string;
  body?: string;
  icon?: string;
  sortOrder?: string;
}

interface CraftDraft {
  editKey?: string;
  stepNumber?: string;
  title?: string;
  body?: string;
  icon?: string;
  label?: string;
  sortOrder?: string;
}

interface EditorialDraft {
  editKey?: string;
  slug?: string;
  kicker?: string;
  title?: string;
  subtitle?: string;
  body?: string;
  imageUrl?: string;
  imageAlt?: string;
  extra?: string;
}

function useContentDraft<T extends { editKey?: string }>(
  editKey: string,
  restoreStored: boolean,
): T | null {
  const storedRaw = useSyncExternalStore(
    subscribeSessionDraftNoop,
    () => getSessionDraftSnapshot(CONTENT_DRAFT_STORAGE, editKey, restoreStored),
    getServerSessionDraftSnapshot,
  );

  useEffect(() => {
    if (!storedRaw) {
      return;
    }
    clearSessionDraftStorage(CONTENT_DRAFT_STORAGE);
  }, [storedRaw]);

  if (!storedRaw) {
    return null;
  }
  try {
    return JSON.parse(storedRaw) as T;
  } catch {
    return null;
  }
}

function stashDraft(editKey: string, payload: Record<string, unknown>) {
  try {
    sessionStorage.setItem(CONTENT_DRAFT_STORAGE, JSON.stringify({ ...payload, editKey }));
  } catch {
    /* quota */
  }
  forgetSessionDraftSnapshot(CONTENT_DRAFT_STORAGE, editKey);
}

export function BotanicalForm({
  botanical,
  restoreStored = false,
}: {
  botanical?: BotanicalRow;
  restoreStored?: boolean;
}) {
  const editKey = botanical?.id ?? "new";
  const draft = useContentDraft<BotanicalDraft>(editKey, restoreStored);

  return (
    <form
      key={`${editKey}:${draft ? "draft" : "base"}`}
      action={botanical ? updateBotanical : createBotanical}
      className="grid gap-3 md:grid-cols-2"
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        stashDraft(editKey, {
          origin: String(data.get("origin") ?? ""),
          name: String(data.get("name") ?? ""),
          latin: String(data.get("latin") ?? ""),
          body: String(data.get("body") ?? ""),
          icon: String(data.get("icon") ?? ""),
          sortOrder: String(data.get("sortOrder") ?? ""),
        });
      }}
    >
      {botanical ? <input type="hidden" name="id" value={botanical.id} /> : null}
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Origin
        <input
          name="origin"
          required
          defaultValue={draft?.origin ?? botanical?.origin ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Name
        <input
          name="name"
          required
          defaultValue={draft?.name ?? botanical?.name ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Latin
        <input
          name="latin"
          required
          defaultValue={draft?.latin ?? botanical?.latin ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Icon
        <input
          name="icon"
          required
          defaultValue={draft?.icon ?? botanical?.icon ?? ""}
          placeholder="local_florist"
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
        Body
        <textarea
          name="body"
          required
          rows={4}
          defaultValue={draft?.body ?? botanical?.body ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Sort order
        <input
          name="sortOrder"
          required
          inputMode="numeric"
          defaultValue={draft?.sortOrder ?? String(botanical?.sort_order ?? 0)}
          className={fieldClass}
        />
      </label>
      <div className="flex items-end">
        <button type="submit" className={primaryButton}>
          {botanical ? "Save botanical" : "Create botanical"}
        </button>
      </div>
    </form>
  );
}

export function CraftStepForm({
  step,
  restoreStored = false,
}: {
  step?: CraftStepRow;
  restoreStored?: boolean;
}) {
  const editKey = step?.id ?? "new";
  const draft = useContentDraft<CraftDraft>(editKey, restoreStored);

  return (
    <form
      key={`${editKey}:${draft ? "draft" : "base"}`}
      action={step ? updateCraftStep : createCraftStep}
      className="grid gap-3 md:grid-cols-2"
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        stashDraft(editKey, {
          stepNumber: String(data.get("stepNumber") ?? ""),
          title: String(data.get("title") ?? ""),
          body: String(data.get("body") ?? ""),
          icon: String(data.get("icon") ?? ""),
          label: String(data.get("label") ?? ""),
          sortOrder: String(data.get("sortOrder") ?? ""),
        });
      }}
    >
      {step ? <input type="hidden" name="id" value={step.id} /> : null}
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Step number
        <input
          name="stepNumber"
          required
          defaultValue={draft?.stepNumber ?? step?.step_number ?? ""}
          placeholder="01"
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Title
        <input
          name="title"
          required
          defaultValue={draft?.title ?? step?.title ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Icon
        <input
          name="icon"
          required
          defaultValue={draft?.icon ?? step?.icon ?? ""}
          placeholder="potted_plant"
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Label
        <input
          name="label"
          required
          defaultValue={draft?.label ?? step?.label ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
        Body
        <textarea
          name="body"
          required
          rows={4}
          defaultValue={draft?.body ?? step?.body ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Sort order
        <input
          name="sortOrder"
          required
          inputMode="numeric"
          defaultValue={draft?.sortOrder ?? String(step?.sort_order ?? 0)}
          className={fieldClass}
        />
      </label>
      <div className="flex items-end">
        <button type="submit" className={primaryButton}>
          {step ? "Save craft step" : "Create craft step"}
        </button>
      </div>
    </form>
  );
}

export function EditorialForm({
  page,
  restoreStored = false,
}: {
  page?: EditorialRow;
  restoreStored?: boolean;
}) {
  const editKey = page?.slug ?? "new";
  const draft = useContentDraft<EditorialDraft>(editKey, restoreStored);
  const extraDefault = draft?.extra ?? (page ? formatEditorialExtra(page.extra) : "{}");

  return (
    <form
      key={`${editKey}:${draft ? "draft" : "base"}`}
      action={page ? updateEditorialPage : createEditorialPage}
      className="grid gap-3 md:grid-cols-2"
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        stashDraft(editKey, {
          slug: String(data.get("slug") ?? ""),
          kicker: String(data.get("kicker") ?? ""),
          title: String(data.get("title") ?? ""),
          subtitle: String(data.get("subtitle") ?? ""),
          body: String(data.get("body") ?? ""),
          imageUrl: String(data.get("imageUrl") ?? ""),
          imageAlt: String(data.get("imageAlt") ?? ""),
          extra: String(data.get("extra") ?? ""),
        });
      }}
    >
      {page ? <input type="hidden" name="originalSlug" value={page.slug} /> : null}
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Slug
        <input
          name="slug"
          required
          defaultValue={draft?.slug ?? page?.slug ?? ""}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          title="Lowercase letters, numbers, and single hyphens"
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Kicker
        <input name="kicker" defaultValue={draft?.kicker ?? page?.kicker ?? ""} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
        Title
        <input
          name="title"
          required
          defaultValue={draft?.title ?? page?.title ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
        Subtitle
        <input
          name="subtitle"
          defaultValue={draft?.subtitle ?? page?.subtitle ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
        Body
        <textarea
          name="body"
          required
          rows={6}
          defaultValue={draft?.body ?? page?.body ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Image URL
        <input
          name="imageUrl"
          type="url"
          defaultValue={draft?.imageUrl ?? page?.image_url ?? ""}
          placeholder="Optional https URL"
          className={fieldClass}
        />
        <span className="font-body text-body normal-case tracking-normal text-on-surface-variant">
          Leave blank for no image. HTTPS from Google or this project&apos;s storage only.
        </span>
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Image description
        <input
          name="imageAlt"
          defaultValue={draft?.imageAlt ?? page?.image_alt ?? ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
        Extra (JSON)
        <textarea name="extra" rows={8} defaultValue={extraDefault} spellCheck={false} className={fieldClass} />
        <span className="font-body text-body normal-case tracking-normal text-on-surface-variant">
          Home hero and philosophy sections store structured fields here. Must be a JSON object.
        </span>
      </label>
      <div className="md:col-span-2">
        <button type="submit" className={primaryButton}>
          {page ? "Save editorial page" : "Create editorial page"}
        </button>
      </div>
    </form>
  );
}
