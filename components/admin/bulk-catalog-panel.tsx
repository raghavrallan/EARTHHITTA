"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  bulkArchiveProducts,
  bulkPublishProducts,
  bulkSetProductStock,
} from "@/app/admin/actions";
import { deskCell, deskHead, DeskTable, LowMark } from "@/app/admin/desk-ui";
import { FormulationDialog, type FormulationDraft, type FormulationFormDraft } from "@/components/admin/formulation-dialog";
import { fieldClass, primaryButton, quietButton } from "@/components/ui/forms";
import {
  BULK_STOCK_MAX,
  bulkCatalogActionLabel,
  type BulkCatalogAction,
} from "@/lib/bulk-catalog";
import { formatMoney } from "@/lib/money";

export type BulkCatalogProduct = FormulationDraft & {
  collectionName: string;
  unitsSold: number;
  low: boolean;
};

type PendingBulk = {
  action: BulkCatalogAction;
  stock?: number;
};

interface CollectionOption {
  id: string;
  name: string;
}

export function BulkCatalogPanel({
  products,
  collections,
  editingProduct,
  draft,
  editingOffPage,
}: {
  products: BulkCatalogProduct[];
  collections: CollectionOption[];
  editingProduct?: BulkCatalogProduct;
  draft?: FormulationFormDraft | null;
  editingOffPage?: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [pending, setPending] = useState<PendingBulk | null>(null);
  const [stockInput, setStockInput] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const pageIds = useMemo(() => products.map((product) => product.id), [products]);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const selectedCount = selected.size;
  const selectedProducts = useMemo(() => {
    const onPage = products.filter((product) => selected.has(product.id));
    if (
      editingOffPage &&
      editingProduct &&
      selected.has(editingProduct.id) &&
      !onPage.some((product) => product.id === editingProduct.id)
    ) {
      return [editingProduct, ...onPage];
    }
    return onPage;
  }, [products, selected, editingOffPage, editingProduct]);

  function toggleOne(id: string) {
    setPending(null);
    setLocalError(null);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function selectAllOnPage() {
    setPending(null);
    setLocalError(null);
    setSelected(new Set(pageIds));
  }

  function clearSelection() {
    setPending(null);
    setLocalError(null);
    setStockInput("");
    setSelected(new Set());
  }

  function beginAction(action: BulkCatalogAction) {
    setLocalError(null);
    if (selectedCount === 0) {
      setLocalError("Select at least one formulation.");
      return;
    }
    if (action === "set_stock") {
      const raw = stockInput.trim();
      if (!raw) {
        setLocalError("Enter a stock amount.");
        return;
      }
      if (!/^\d+$/.test(raw)) {
        setLocalError("Stock must be a whole number.");
        return;
      }
      const stock = Number(raw);
      if (!Number.isSafeInteger(stock) || stock < 0 || stock > BULK_STOCK_MAX) {
        setLocalError(`Stock must be between 0 and ${BULK_STOCK_MAX}.`);
        return;
      }
      setPending({ action, stock });
      return;
    }
    setPending({ action });
  }

  function cancelPending() {
    setPending(null);
  }

  const pendingLabel = pending ? bulkCatalogActionLabel(pending.action) : "";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-outline-variant/70 bg-surface-low px-4 py-3">
        <p className="font-body text-body text-on-surface" aria-live="polite">
          {selectedCount === 0
            ? "Select formulations for bulk actions."
            : `${selectedCount} selected`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={quietButton} onClick={selectAllOnPage} disabled={pageIds.length === 0}>
            Select all on page
          </button>
          <button type="button" className={quietButton} onClick={clearSelection} disabled={selectedCount === 0}>
            Clear selection
          </button>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 font-body text-label-sm uppercase tracking-wider text-primary">
            Set stock
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={BULK_STOCK_MAX}
              step={1}
              value={stockInput}
              onChange={(event) => {
                setStockInput(event.target.value);
                setLocalError(null);
              }}
              className={`${fieldClass} w-24`}
              aria-label="Bulk stock value"
            />
          </label>
          <button
            type="button"
            className={quietButton}
            disabled={selectedCount === 0}
            onClick={() => beginAction("set_stock")}
          >
            Set stock
          </button>
          <button
            type="button"
            className={quietButton}
            disabled={selectedCount === 0}
            onClick={() => beginAction("publish")}
          >
            Publish selected
          </button>
          <button
            type="button"
            className={quietButton}
            disabled={selectedCount === 0}
            onClick={() => beginAction("archive")}
          >
            Archive selected
          </button>
        </div>
      </div>

      {localError ? (
        <p role="alert" className="font-body text-body text-tertiary">
          {localError}
        </p>
      ) : null}

      {pending ? (
        <section
          className="rounded-2xl border border-outline-variant/70 bg-surface-low p-4 md:p-5"
          aria-labelledby="bulk-confirm-heading"
        >
          <h2 id="bulk-confirm-heading" className="font-display text-headline-sm text-primary">
            Confirm {pendingLabel.toLowerCase()}
          </h2>
          <p className="mt-2 font-body text-body text-on-surface-variant">
            {pending.action === "set_stock"
              ? `Set stock to ${pending.stock} for these formulations:`
              : pending.action === "publish"
                ? "Publish these formulations to the shop:"
                : "Archive these formulations (hidden from the shop):"}
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 font-body text-body text-on-surface">
            {selectedProducts.map((product) => (
              <li key={product.id}>{product.name}</li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <BulkConfirmForm action={pending.action} productIds={[...selected]} stock={pending.stock} />
            <button type="button" className={quietButton} onClick={cancelPending}>
              Cancel
            </button>
          </div>
        </section>
      ) : null}

      <ul className="flex flex-col gap-4 md:hidden">
        {editingOffPage && editingProduct ? (
          <ProductMobileCard
            product={editingProduct}
            collections={collections}
            selected={selected.has(editingProduct.id)}
            onToggle={() => toggleOne(editingProduct.id)}
            trigger="Editing"
            draft={draft}
            autoOpen
            highlight
          />
        ) : null}
        {products.map((product) => {
          const openThis = editingProduct?.id === product.id;
          return (
            <ProductMobileCard
              key={product.id}
              product={product}
              collections={collections}
              selected={selected.has(product.id)}
              onToggle={() => toggleOne(product.id)}
              trigger={openThis ? "Editing" : "Edit"}
              draft={openThis ? draft : null}
              autoOpen={openThis}
            />
          );
        })}
      </ul>

      <div className="hidden md:block">
        <DeskTable className="min-w-[56rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Select</span>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() => {
                    if (allSelected) {
                      clearSelection();
                    } else {
                      selectAllOnPage();
                    }
                  }}
                  aria-label="Select all formulations on this page"
                />
              </th>
              <th scope="col" className={deskHead}>
                Name
              </th>
              <th scope="col" className={deskHead}>
                Collection
              </th>
              <th scope="col" className={deskHead}>
                Price
              </th>
              <th scope="col" className={deskHead}>
                Stock
              </th>
              <th scope="col" className={deskHead}>
                Published
              </th>
              <th scope="col" className={deskHead}>
                Units sold (paid)
              </th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {editingOffPage && editingProduct ? (
              <tr className="bg-surface-container">
                <td className={deskCell}>
                  <input
                    type="checkbox"
                    checked={selected.has(editingProduct.id)}
                    onChange={() => toggleOne(editingProduct.id)}
                    aria-label={`Select ${editingProduct.name}`}
                  />
                </td>
                <ProductCells
                  name={editingProduct.name}
                  collectionName={editingProduct.collectionName}
                  priceCents={editingProduct.price_cents}
                  stock={editingProduct.stock}
                  published={editingProduct.published}
                  unitsSold={editingProduct.unitsSold}
                  low={editingProduct.low}
                />
                <td className={deskCell}>
                  <FormulationDialog
                    product={editingProduct}
                    collections={collections}
                    returnTo="/admin/products"
                    trigger="Editing"
                    draft={draft}
                    autoOpen
                  />
                </td>
              </tr>
            ) : null}
            {products.map((product) => {
              const openThis = editingProduct?.id === product.id;
              return (
                <tr key={product.id}>
                  <td className={deskCell}>
                    <input
                      type="checkbox"
                      checked={selected.has(product.id)}
                      onChange={() => toggleOne(product.id)}
                      aria-label={`Select ${product.name}`}
                    />
                  </td>
                  <ProductCells
                    name={product.name}
                    collectionName={product.collectionName}
                    priceCents={product.price_cents}
                    stock={product.stock}
                    published={product.published}
                    unitsSold={product.unitsSold}
                    low={product.low}
                  />
                  <td className={deskCell}>
                    <FormulationDialog
                      product={product}
                      collections={collections}
                      returnTo="/admin/products"
                      trigger={openThis ? "Editing" : "Edit"}
                      draft={openThis ? draft : null}
                      autoOpen={openThis}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DeskTable>
      </div>
    </div>
  );
}

function ProductMobileCard({
  product,
  collections,
  selected,
  onToggle,
  trigger,
  draft,
  autoOpen = false,
  highlight = false,
}: {
  product: BulkCatalogProduct;
  collections: CollectionOption[];
  selected: boolean;
  onToggle: () => void;
  trigger: string;
  draft?: FormulationFormDraft | null;
  autoOpen?: boolean;
  highlight?: boolean;
}) {
  return (
    <li
      className={`rounded-2xl border border-outline-variant/70 p-4 ${
        highlight ? "bg-surface-container" : "bg-surface-low"
      }`}
    >
      <div className="flex flex-col gap-3">
        <label className="flex items-start gap-3 font-body text-body text-on-surface">
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggle}
            aria-label={`Select ${product.name}`}
            className="mt-1"
          />
          <span>
            <span className="block font-display text-title text-primary">{product.name}</span>
            <span className="mt-1 block text-on-surface-variant">{product.collectionName}</span>
          </span>
        </label>
        <p className="font-body text-body tabular-nums text-on-surface">
          {formatMoney(product.price_cents)} · stock {product.stock}
          {product.low ? <LowMark /> : null}
        </p>
        <p className="font-body text-body text-on-surface-variant">
          {product.published ? "Published" : "Hidden"} · {product.unitsSold} units sold (paid)
        </p>
        <FormulationDialog
          product={product}
          collections={collections}
          returnTo="/admin/products"
          trigger={trigger}
          draft={draft}
          autoOpen={autoOpen}
        />
      </div>
    </li>
  );
}

function ProductCells({
  name,
  collectionName,
  priceCents,
  stock,
  published,
  unitsSold,
  low,
}: {
  name: string;
  collectionName: string;
  priceCents: number;
  stock: number;
  published: boolean;
  unitsSold: number;
  low: boolean;
}): ReactNode {
  return (
    <>
      <td className={deskCell}>{name}</td>
      <td className={deskCell}>{collectionName}</td>
      <td className={`${deskCell} tabular-nums`}>{formatMoney(priceCents)}</td>
      <td className={`${deskCell} tabular-nums`}>
        {stock}
        {low ? <LowMark /> : null}
      </td>
      <td className={deskCell}>{published ? "Published" : "Hidden"}</td>
      <td className={`${deskCell} tabular-nums`}>{unitsSold}</td>
    </>
  );
}

function BulkConfirmForm({
  action,
  productIds,
  stock,
}: {
  action: BulkCatalogAction;
  productIds: string[];
  stock?: number;
}) {
  const formAction =
    action === "publish"
      ? bulkPublishProducts
      : action === "archive"
        ? bulkArchiveProducts
        : bulkSetProductStock;

  return (
    <form action={formAction} className="inline">
      {productIds.map((id) => (
        <input key={id} type="hidden" name="productIds" value={id} />
      ))}
      {action === "set_stock" && stock != null ? (
        <input type="hidden" name="stock" value={String(stock)} />
      ) : null}
      <button type="submit" className={primaryButton}>
        Confirm {bulkCatalogActionLabel(action).toLowerCase()}
      </button>
    </form>
  );
}
