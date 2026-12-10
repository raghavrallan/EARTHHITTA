"use client";

import { useRef, type ReactNode } from "react";
import { deleteProduct, saveProduct, setProductListed } from "@/app/admin/actions";
import { ImageUrlField } from "@/components/admin/image-url-field";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { fieldClass, primaryButton, quietButton } from "@/components/ui/forms";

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

interface CollectionOption {
  id: string;
  name: string;
}

export function FormulationDialog({
  product,
  collections,
  returnTo,
  trigger,
}: {
  product?: FormulationDraft;
  collections: CollectionOption[];
  returnTo: "/admin/products" | "/admin/operations";
  trigger: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const title = product ? `Edit ${product.name}` : "New formulation";

  return (
    <>
      <button type="button" className={quietButton} onClick={() => dialogRef.current?.showModal()}>
        {trigger}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={product ? `formulation-${product.id}` : "formulation-new"}
        className="m-auto w-[min(42rem,calc(100%-2rem))] rounded-2xl border border-outline-variant bg-surface p-5 text-on-surface backdrop:bg-primary/40"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={product ? `formulation-${product.id}` : "formulation-new"} className="font-display text-headline-sm text-primary">
            {title}
          </h2>
          <button type="button" className={quietButton} onClick={() => dialogRef.current?.close()}>
            Close
          </button>
        </div>
        <form action={saveProduct} className="grid gap-3 md:grid-cols-2">
          <input type="hidden" name="returnTo" value={returnTo} />
          {product ? <input type="hidden" name="id" value={product.id} /> : null}
          <Field label="Name" name="name" defaultValue={product?.name} required />
          <Field label="Slug" name="slug" defaultValue={product?.slug} required />
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Collection
            <select name="collectionId" defaultValue={product?.collection_id ?? collections[0]?.id} className={fieldClass} required>
              {collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Ritual
            <select name="ritual" defaultValue={product?.ritual ?? "skincare"} className={fieldClass}>
              <option value="skincare">Skincare</option>
              <option value="teas">Teas</option>
            </select>
          </label>
          <Field label="Latin or size" name="latin" defaultValue={product?.latin} required />
          <Field label="Badge" name="badge" defaultValue={product?.badge} required />
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Badge tone
            <select name="badgeTone" defaultValue={product?.badge_tone ?? "primary"} className={fieldClass}>
              <option value="primary">Primary</option>
              <option value="secondary">Secondary</option>
              <option value="tertiary">Tertiary</option>
            </select>
          </label>
          <Field label="Price in rupees" name="price" defaultValue={product ? (product.price_cents / 100).toFixed(2) : ""} required />
          <Field label="Stock" name="stock" type="number" min={0} defaultValue={String(product?.stock ?? 0)} required />
          <Field label="Weight in grams" name="weightGrams" type="number" min={1} max={20000} defaultValue={String(product?.weight_grams ?? 250)} required />
          <Field label="Sort order" name="sortOrder" type="number" min={0} defaultValue={String(product?.sort_order ?? 0)} />
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
            Summary
            <textarea name="summary" required defaultValue={product?.summary} rows={3} className={fieldClass} />
          </label>
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
            Description
            <textarea name="description" required defaultValue={product?.description} rows={4} className={fieldClass} />
          </label>
          <ImageUrlField folder="products" defaultValue={product?.image_url} className="md:col-span-2" />
          <Field label="Image description" name="imageAlt" defaultValue={product?.image_alt} required className="md:col-span-2" />
          <label className="flex items-center gap-2 font-body text-body text-on-surface md:col-span-2">
            <input type="checkbox" name="published" defaultChecked={product?.published ?? true} />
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
              <button className={quietButton}>{product.published ? "Archive" : "Put back on the shop"}</button>
            </form>
            <form action={deleteProduct}>
              <input type="hidden" name="returnTo" value={returnTo} />
              <input type="hidden" name="id" value={product.id} />
              <ConfirmSubmit
                label="Delete"
                message="Delete this formulation? If it is already on an order, it will be archived instead."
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
