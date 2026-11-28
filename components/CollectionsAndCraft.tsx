'use client';

import { ArrowRight, FlaskConical, Hash, Recycle, Sprout } from 'lucide-react';
import BotanicalImage from './BotanicalImage';
import {
  COLLECTIONS,
  CRAFTSMANSHIP_STEPS,
  CraftsmanshipStep,
  ProductCategory,
} from '@/data/apothecary';

interface CollectionsAndCraftProps {
  onSelectCollection: (category: ProductCategory) => void;
}

function StepIcon({ name }: { name: CraftsmanshipStep['iconName'] }) {
  switch (name) {
    case 'sprout':
      return <Sprout className="w-[18px] h-[18px]" />;
    case 'flask':
      return <FlaskConical className="w-[18px] h-[18px]" />;
    case 'hash':
      return <Hash className="w-[18px] h-[18px]" />;
    case 'recycle':
      return <Recycle className="w-[18px] h-[18px]" />;
  }
}

export default function CollectionsAndCraft({
  onSelectCollection,
}: CollectionsAndCraftProps) {
  return (
    <>
      {/* SHOP BY COLLECTION (EDITORIAL TILES) */}
      <section className="w-full bg-surface py-16 lg:py-24 px-6 md:px-10 lg:px-16">
        <div className="max-w-7xl mx-auto flex flex-col gap-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-[0.1em] text-secondary font-semibold">
                Formulation Portfolios
              </span>
              <h2 className="font-display text-[32px] sm:text-[40px] leading-[1.18] text-primary tracking-tight mt-1 text-balance">
                Shop by Curated Ritual
              </h2>
            </div>
            <p className="text-sm leading-[22px] text-on-surface-variant max-w-md">
              Explore three pillars of daily restoration: cellular facial elixirs, internal grounding infusions, and nutritive body balms.
            </p>
          </div>

          {/* 3 Asymmetric Editorial Tiles */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {COLLECTIONS.map((collection) => (
              <button
                key={collection.id}
                type="button"
                onClick={() => onSelectCollection(collection.filterCategory)}
                className="group text-left relative flex flex-col rounded-2xl overflow-hidden bg-surface-container-low shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
              >
                <div className="relative w-full h-80 overflow-hidden bg-surface-container">
                  <BotanicalImage
                    src={collection.imageUrl}
                    alt={collection.imageAlt}
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    sizes="(max-width: 768px) 100vw, 33vw"
                  />
                  <span className="absolute top-4 left-4 bg-surface/92 backdrop-blur-md px-3 py-1 rounded text-primary text-[11px] uppercase tracking-[0.08em] font-medium">
                    {collection.kicker}
                  </span>
                </div>

                <div className="p-6 sm:p-7 flex flex-col flex-grow justify-between gap-5 w-full">
                  <div>
                    <h3 className="font-display text-[26px] leading-[34px] text-primary group-hover:text-tertiary-container transition-colors">
                      {collection.title}
                    </h3>
                    <p className="text-sm leading-[22px] text-on-surface-variant mt-2">
                      {collection.description}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-primary/5 flex items-center justify-between text-primary text-xs font-semibold uppercase tracking-[0.08em] group-hover:translate-x-1 transition-transform">
                    <span>{collection.countLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* OUR CRAFTSMANSHIP (4-STEP VISUAL JOURNEY) */}
      <section className="w-full bg-surface-container-high py-16 lg:py-24 px-6 md:px-10 lg:px-16">
        <div className="max-w-7xl mx-auto flex flex-col gap-12">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs uppercase tracking-[0.1em] text-secondary font-semibold">
              Artisanal Method
            </span>
            <h2 className="font-display text-[32px] sm:text-[40px] leading-[1.18] text-primary tracking-tight mt-2 text-balance">
              Small Batches. Thoughtful Hands.
              <br />
              Natural Rituals.
            </h2>
            <p className="text-sm leading-[22px] text-on-surface-variant mt-3">
              Every remedy passes through a four-stage process dictated by solar alignment, gentle human touch, and unhurried extraction.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {CRAFTSMANSHIP_STEPS.map((item) => (
              <div
                key={item.step}
                className="bg-surface rounded-xl p-6 sm:p-7 shadow-sm flex flex-col justify-between gap-6 hover:-translate-y-1 transition-transform duration-300"
              >
                <div>
                  <span className="font-display text-[38px] leading-none text-secondary-fixed-dim/80 tabular-nums">
                    {item.step}
                  </span>
                  <h3 className="font-display text-[22px] leading-[28px] text-primary mt-3">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-[22px] text-on-surface-variant mt-2.5">
                    {item.description}
                  </p>
                </div>
                <div className="pt-3 border-t border-primary/5 flex items-center gap-2 text-secondary text-[11px] uppercase tracking-[0.08em] font-medium">
                  <StepIcon name={item.iconName} />
                  <span>{item.tag}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
