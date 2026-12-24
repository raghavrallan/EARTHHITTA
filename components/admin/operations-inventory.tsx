"use client";

import { useState } from "react";
import { saveWeight } from "@/app/admin/operations/actions";
import { deskCell, deskHead, DeskTable, LowMark } from "@/app/admin/desk-ui";
import {
  FormulationDialog,
  FormulationEditTrigger,
  type FormulationDraft,
} from "@/components/admin/formulation-dialog";
import { quietButton } from "@/components/ui/forms";

interface CollectionOption {
  id: string;
  name: string;
}

export function OperationsInventory({
  inventory,
  collections,
  threshold,
}: {
  inventory: FormulationDraft[];
  collections: CollectionOption[];
  threshold: number;
}) {
  const [openProduct, setOpenProduct] = useState<FormulationDraft | null>(null);

  return (
    <>
      {openProduct ? (
        <FormulationDialog
          product={openProduct}
          collections={collections}
          returnTo="/admin/operations"
          hideTrigger
          open
          onClose={() => setOpenProduct(null)}
        />
      ) : null}

      <ul className="flex flex-col gap-4 md:hidden">
        {inventory.map((product) => (
          <li
            key={product.id}
            className="rounded-2xl border border-outline-variant/70 bg-surface-low p-4"
          >
            <p className="font-display text-title text-primary">
              {product.name}
              {product.published ? "" : <span className="text-on-surface-variant"> · hidden</span>}
            </p>
            <p className="mt-2 font-body text-body tabular-nums text-on-surface">
              Stock {product.stock}
              {product.stock <= threshold ? <LowMark /> : null}
            </p>
            <form action={saveWeight} className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <input type="hidden" name="productId" value={product.id} />
              <input
                name="weightGrams"
                type="number"
                min={1}
                max={20000}
                defaultValue={product.weight_grams}
                aria-label={`${product.name} weight in grams`}
                className="w-full max-w-[10rem] border border-outline-variant bg-surface px-2 py-2 font-body text-body text-on-surface"
              />
              <button className={quietButton} aria-label={`Save grams for ${product.name}`}>
                Save grams
              </button>
            </form>
            <div className="mt-3">
              <FormulationEditTrigger name={product.name} onOpen={() => setOpenProduct(product)} />
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden md:block">
        <DeskTable className="min-w-[48rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>Formulation</th>
              <th scope="col" className={deskHead}>Stock</th>
              <th scope="col" className={deskHead}>Weight</th>
              <th scope="col" className={deskHead}>Manage</th>
            </tr>
          </thead>
          <tbody>
            {inventory.map((product) => (
              <tr key={product.id}>
                <td className={deskCell}>
                  {product.name}
                  {product.published ? "" : <span className="text-on-surface-variant"> · hidden</span>}
                </td>
                <td className={deskCell}>
                  {product.stock}
                  {product.stock <= threshold ? <LowMark /> : null}
                </td>
                <td className={deskCell}>
                  <form action={saveWeight} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="productId" value={product.id} />
                    <input
                      name="weightGrams"
                      type="number"
                      min={1}
                      max={20000}
                      defaultValue={product.weight_grams}
                      aria-label={`${product.name} weight in grams`}
                      className="w-24 border border-outline-variant bg-surface px-2 py-2 font-body text-body text-on-surface"
                    />
                    <button className={quietButton} aria-label={`Save grams for ${product.name}`}>
                      Save grams
                    </button>
                  </form>
                </td>
                <td className={deskCell}>
                  <FormulationEditTrigger name={product.name} onOpen={() => setOpenProduct(product)} />
                </td>
              </tr>
            ))}
          </tbody>
        </DeskTable>
      </div>
    </>
  );
}
