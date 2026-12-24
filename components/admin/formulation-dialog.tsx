"use client";

import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import { deleteProduct, saveProduct, setProductListed } from "@/app/admin/actions";
import { ImageUrlField } from "@/components/admin/image-url-field";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { fieldClass, primaryButton, quietButton } from "@/components/ui/forms";
import { PRODUCT_DRAFT_STORAGE } from "@/lib/desk-helpers";
import { productRowActionLabel } from "@/lib/orphan-media";
import {
  clearSessionDraftStorage,
  forgetSessionDraftSnapshot,
  getServerSessionDraftSnapshot,
  getSessionDraftSnapshot,
  subscribeSessionDraftNoop,
} from "@/lib/session-draft-snapshot";

export interface FormulationDraft {
  id: string;
  collection_id: string;
  slug: string;
  name: string;
  ritual: string;
  latin: string;
  badge: string;
  badge_tone: string;
  price_cents: number;
  stock: number;
  summary: string;
  description: string;
  image_url: string;
  image_alt: string;
  published: boolean;
  sort_order: number;
  weight_grams: number;
}

export interface FormulationFormDraft {
  id?: string;
  collectionId?: string;
  slug?: string;
  name?: string;
  ritual?: string;
  latin?: string;
  badge?: string;
  badgeTone?: string;
  price?: string;
  stock?: string;
  summary?: string;
  description?: string;
  imageUrl?: string;
  imageAlt?: string;
  published?: boolean;
  sortOrder?: string;
  weightGrams?: string;
}

interface CollectionOption {
  id: string;
  name: string;
}

export function FormulationEditTrigger({
  name,
  label = "Edit",
  onOpen,
}: {
  name: string;
  label?: string;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className={quietButton}
      aria-label={productRowActionLabel(label, name)}
      onClick={onOpen}
    >
      {label}
    </button>
  );
}

export function FormulationDialog({
  product,
  collections,
  returnTo,
  trigger,
  draft,
  autoOpen = false,
  open,
  hideTrigger = false,
  onClose,
}: {
  product?: FormulationDraft;
  collections: CollectionOption[];
  returnTo: "/admin/products" | "/admin/operations";
  trigger?: ReactNode;
  draft?: FormulationFormDraft | null;
  autoOpen?: boolean;
  open?: boolean;
  hideTrigger?: boolean;
  onClose?: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const title = product ? `Edit ${product.name}` : "New formulation";
  const triggerLabel = product
    ? productRowActionLabel(typeof trigger === "string" ? trigger : "Edit", product.name)
    : typeof trigger === "string"
      ? trigger
      : "New formulation";
  const editKey = product?.id ?? "new";
  const hasServerDraft = Boolean(draft);
  const shouldShow = Boolean(open) || autoOpen;
  const restoreEnabled = autoOpen && !hasServerDraft;
  const storedRaw = useSyncExternalStore(
    subscribeSessionDraftNoop,
    () => getSessionDraftSnapshot(PRODUCT_DRAFT_STORAGE, editKey, restoreEnabled),
    getServerSessionDraftSnapshot,
  );
  const storedDraft = storedRaw ? (JSON.parse(storedRaw) as FormulationFormDraft) : null;
  const values = mergeDraft(product, draft ?? storedDraft);

  useEffect(() => {
    if (!storedRaw) {
      return;
    }
    clearSessionDraftStorage(PRODUCT_DRAFT_STORAGE);
  }, [storedRaw]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (shouldShow) {
      if (!dialog.open) {
        dialog.showModal();
      }
      return;
    }
    if (open === false && dialog.open) {
      dialog.close();
    }
  }, [shouldShow, open]);

  return (
    <>
      {hideTrigger ? null : (
        <button
          type="button"
          className={quietButton}
          aria-label={triggerLabel}
          onClick={() => dialogRef.current?.showModal()}
        >
          {trigger ?? (product ? "Edit" : "New formulation")}
        </button>
      )}
      <dialog
        ref={dialogRef}
        aria-labelledby={headingId}
        onClose={onClose}
        className="m-auto w-[min(42rem,calc(100%-2rem))] rounded-2xl border border-outline-variant bg-surface p-5 text-on-surface backdrop:bg-primary/40"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={headingId} className="font-display text-headline-sm text-primary">
            {title}
          </h2>
          <button type="button" className={quietButton} onClick={() => dialogRef.current?.close()}>
            Close
          </button>
        </div>
        <form
          action={saveProduct}
          className="grid gap-3 md:grid-cols-2"
          onSubmit={(event) => {
            const form = event.currentTarget;
            const data = new FormData(form);
            const payload = {
              editKey,
              id: String(data.get("id") ?? ""),
              collectionId: String(data.get("collectionId") ?? ""),
              slug: String(data.get("slug") ?? ""),
              name: String(data.get("name") ?? ""),
              ritual: String(data.get("ritual") ?? ""),
              latin: String(data.get("latin") ?? ""),
              badge: String(data.get("badge") ?? ""),
              badgeTone: String(data.get("badgeTone") ?? ""),
              price: String(data.get("price") ?? ""),
              stock: String(data.get("stock") ?? ""),
              summary: String(data.get("summary") ?? ""),
              description: String(data.get("description") ?? ""),
              imageUrl: String(data.get("imageUrl") ?? ""),
              imageAlt: String(data.get("imageAlt") ?? ""),
              published: data.get("published") === "on",
              sortOrder: String(data.get("sortOrder") ?? "0"),
              weightGrams: String(data.get("weightGrams") ?? "250"),
            };
            try {
              sessionStorage.setItem(PRODUCT_DRAFT_STORAGE, JSON.stringify(payload));
            } catch {
              /* quota */
            }
            forgetSessionDraftSnapshot(PRODUCT_DRAFT_STORAGE, editKey);
          }}
        >
          <input type="hidden" name="returnTo" value={returnTo} />
          {product ? <input type="hidden" name="id" value={product.id} /> : null}
          <Field label="Name" name="name" defaultValue={values.name} required />
          <Field label="Slug" name="slug" defaultValue={values.slug} required />
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Collection
            <select name="collectionId" defaultValue={values.collectionId ?? collections[0]?.id} className={fieldClass} required>
              {collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Ritual
            <select name="ritual" defaultValue={values.ritual ?? "skincare"} className={fieldClass}>
              <option value="skincare">Skincare</option>
              <option value="teas">Teas</option>
            </select>
          </label>
          <Field label="Latin or size" name="latin" defaultValue={values.latin} required />
          <Field label="Badge" name="badge" defaultValue={values.badge} required />
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Badge tone
            <select name="badgeTone" defaultValue={values.badgeTone ?? "primary"} className={fieldClass}>
              <option value="primary">Primary</option>
              <option value="secondary">Secondary</option>
              <option value="tertiary">Tertiary</option>
            </select>
          </label>
          <Field label="Price in rupees" name="price" defaultValue={values.price} required />
          <Field label="Stock" name="stock" type="number" min={0} defaultValue={values.stock} required />
          <Field label="Weight in grams" name="weightGrams" type="number" min={1} max={20000} defaultValue={values.weightGrams} required />
          <Field label="Sort order" name="sortOrder" type="number" min={0} defaultValue={values.sortOrder} />
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
            Summary
            <textarea name="summary" required defaultValue={values.summary} rows={3} className={fieldClass} />
          </label>
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
            Description
            <textarea name="description" required defaultValue={values.description} rows={4} className={fieldClass} />
          </label>
          <ImageUrlField folder="products" defaultValue={values.imageUrl || product?.image_url} className="md:col-span-2" />
          <Field label="Image description" name="imageAlt" defaultValue={values.imageAlt} required className="md:col-span-2" />
          <label className="flex items-center gap-2 font-body text-body text-on-surface md:col-span-2">
            <input type="checkbox" name="published" defaultChecked={values.published ?? true} />
            On the shop
          </label>
          <div className="md:col-span-2">
            <button className={primaryButton}>{product ? "Save changes" : "Add formulation"}</button>
          </div>
        </form>
        {product ? (
          <div className="mt-4 flex flex-wrap gap-3 border-t border-outline-variant/70 pt-4">
            <form action={setProductListed}>
              <input type="hidden" name="returnTo" value={returnTo} />
              <input type="hidden" name="id" value={product.id} />
              <input type="hidden" name="published" value={product.published ? "false" : "true"} />
              {product.published ? (
                <ConfirmSubmit
                  label="Archive"
                  ariaLabel={productRowActionLabel("Archive", product.name)}
                  message={`Archive ${product.name}? It will be hidden from the shop.`}
                  className={quietButton}
                />
              ) : (
                <button className={quietButton} aria-label={productRowActionLabel("Put back", product.name)}>
                  Put back on the shop
                </button>
              )}
            </form>
            <form action={deleteProduct}>
              <input type="hidden" name="returnTo" value={returnTo} />
              <input type="hidden" name="id" value={product.id} />
              <ConfirmSubmit
                label="Delete"
                ariaLabel={productRowActionLabel("Delete", product.name)}
                message={`Delete ${product.name}? If it is already on an order, it will be archived instead.`}
                className={quietButton}
              />
            </form>
          </div>
        ) : (
          <p className="mt-4 font-body text-body text-on-surface-variant">
            Archive hides a formulation from the shop and keeps its orders. Delete removes one that has never been ordered.
          </p>
        )}
      </dialog>
    </>
  );
}

function mergeDraft(product: FormulationDraft | undefined, draft: FormulationFormDraft | null | undefined) {
  return {
    collectionId: draft?.collectionId ?? product?.collection_id,
    slug: draft?.slug ?? product?.slug,
    name: draft?.name ?? product?.name,
    ritual: draft?.ritual ?? product?.ritual,
    latin: draft?.latin ?? product?.latin,
    badge: draft?.badge ?? product?.badge,
    badgeTone: draft?.badgeTone ?? product?.badge_tone,
    price: draft?.price ?? (product ? (product.price_cents / 100).toFixed(2) : ""),
    stock: draft?.stock ?? String(product?.stock ?? 0),
    summary: draft?.summary ?? product?.summary,
    description: draft?.description ?? product?.description,
    imageUrl: draft?.imageUrl ?? product?.image_url,
    imageAlt: draft?.imageAlt ?? product?.image_alt,
    published: draft?.published ?? product?.published ?? true,
    sortOrder: draft?.sortOrder ?? String(product?.sort_order ?? 0),
    weightGrams: draft?.weightGrams ?? String(product?.weight_grams ?? 250),
  };
}

function Field({
  label,
  name,
  defaultValue,
  type = "text",
  required,
  min,
  max,
  className,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  type?: string;
  required?: boolean;
  min?: number;
  max?: number;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary ${className ?? ""}`}>
      {label}
      <input name={name} type={type} defaultValue={defaultValue} required={required} min={min} max={max} className={fieldClass} />
    </label>
  );
}
