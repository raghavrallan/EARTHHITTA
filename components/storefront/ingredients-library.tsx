"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/storefront/icon";
import {
  BOTANICAL_CATEGORIES,
  botanicalCategoryCounts,
  filterBotanicalsByCategory,
  type BotanicalCategory,
  type IngredientsBotanicalRow,
} from "@/lib/ingredients";

export type IngredientsBotanical = IngredientsBotanicalRow;

interface IngredientsLibraryProps {
  botanicals: IngredientsBotanical[];
}

export function IngredientsLibrary({ botanicals }: IngredientsLibraryProps) {
  const [category, setCategory] = useState<BotanicalCategory>("all");

  const counts = useMemo(() => botanicalCategoryCounts(botanicals), [botanicals]);

  const visible = useMemo(
    () => filterBotanicalsByCategory(botanicals, category),
    [botanicals, category],
  );

  return (
    <>
      <section className="sticky top-20 z-30 w-full border-b border-outline-variant/30 bg-surface/95 px-5 py-4 backdrop-blur-md md:px-10 lg:px-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-3">
          <p className="font-body text-label-sm uppercase tracking-wider text-on-surface-variant">
            Botanical type
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter botanicals">
            {BOTANICAL_CATEGORIES.map((chip) => {
              const selected = category === chip.id;
              const count = counts[chip.id];
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCategory(chip.id)}
                  className={
                    selected
                      ? "shrink-0 rounded-full bg-primary px-3.5 py-1.5 font-body text-label-sm uppercase tracking-wider text-on-primary"
                      : "shrink-0 rounded-full bg-surface-container px-3.5 py-1.5 font-body text-label-sm uppercase tracking-wider text-on-surface-variant transition-colors hover:bg-surface-high hover:text-primary"
                  }
                >
                  {chip.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="w-full px-5 py-space-xl md:px-10 lg:px-16">
        <ul className="mx-auto grid max-w-7xl grid-cols-1 gap-6 lg:grid-cols-2">
          {visible.length === 0 ? (
            <li className="font-body text-body text-on-surface-variant lg:col-span-2">
              {botanicals.length === 0
                ? "No botanicals are published."
                : "No botanicals match this filter yet."}
            </li>
          ) : null}
          {visible.map((item) => (
            <li key={item.id}>
              <article className="flex h-full flex-col justify-between gap-6 rounded-xl bg-surface-low p-6 shadow-sm transition-shadow duration-300 hover:shadow-md lg:p-8">
                <div className="flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="font-body text-label-sm uppercase tracking-widest text-tertiary">
                        {item.latin}
                      </span>
                      <h2 className="mt-1 font-display text-headline-md text-primary">{item.name}</h2>
                    </div>
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-secondary-container text-primary">
                      <Icon name={item.icon} className="text-[24px]" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[0.125rem] bg-surface-container px-3 py-2 font-body text-label-sm text-on-surface-variant">
                    <span className="flex items-center gap-1">
                      <Icon name="location_on" className="text-[16px] text-tertiary" />
                      {item.origin}
                    </span>
                  </div>
                  <p className="font-body text-body leading-relaxed text-on-surface-variant">{item.body}</p>
                </div>
                <div>
                  <Link
                    href="/shop"
                    className="inline-flex items-center justify-center rounded-[0.125rem] bg-primary px-4 py-2 font-body text-label uppercase tracking-wider text-on-primary transition-colors hover:bg-primary-container"
                  >
                    View Formulations
                  </Link>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
