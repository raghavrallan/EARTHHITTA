'use client';

import { motion } from 'motion/react';
import { Check, Plus, Star } from 'lucide-react';
import BotanicalImage from './BotanicalImage';
import { Product, ProductCategory } from '@/data/apothecary';

interface FeaturedProductsProps {
  products: Product[];
  activeCategory: 'All' | ProductCategory;
  onCategoryChange: (category: 'All' | ProductCategory) => void;
  onQuickAdd: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  recentlyAddedId: string | null;
}

const FILTER_TABS: { label: string; value: 'All' | ProductCategory }[] = [
  { label: 'All Formulations', value: 'All' },
  { label: 'Skincare', value: 'Skincare' },
  { label: 'Teas', value: 'Teas' },
  { label: 'Hair & Lip', value: 'Hair & Lip' },
];

function badgeClasses(tone: Product['badgeTone']): string {
  switch (tone) {
    case 'primary':
      return 'bg-primary text-on-primary';
    case 'secondary':
      return 'bg-secondary text-on-secondary';
    case 'tertiary':
      return 'bg-tertiary-container text-on-tertiary-container';
  }
}

export default function FeaturedProducts({
  products,
  activeCategory,
  onCategoryChange,
  onQuickAdd,
  onSelectProduct,
  recentlyAddedId,
}: FeaturedProductsProps) {
  const filteredProducts =
    activeCategory === 'All'
      ? products
      : products.filter((p) => p.category === activeCategory);

  return (
    <section
      id="featured-products"
      className="w-full bg-surface py-16 lg:py-24 px-6 md:px-10 lg:px-16 scroll-mt-28"
    >
      <div className="max-w-7xl mx-auto flex flex-col gap-10">
        {/* Header & Filter Controls */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div>
            <span className="text-xs uppercase tracking-[0.1em] text-secondary font-semibold">
              Apothecary Dispensary
            </span>
            <h2 className="font-display text-[32px] sm:text-[40px] leading-[1.18] text-primary tracking-tight mt-1 text-balance">
              Formulations of the Season
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Filter formulations by category"
            className="flex flex-wrap items-center gap-2"
          >
            {FILTER_TABS.map((tab) => {
              const isActive = activeCategory === tab.value;
              return (
                <button
                  key={tab.value}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => onCategoryChange(tab.value)}
                  className={`px-4 py-2 rounded-full text-[11px] uppercase tracking-[0.08em] font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'bg-surface-container text-on-surface-variant hover:text-primary hover:bg-surface-container-high'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Curated E-Commerce Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredProducts.map((product) => {
            const isAdded = recentlyAddedId === product.id;

            return (
              <motion.article
                key={product.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="group flex flex-col rounded-xl overflow-hidden bg-surface-container-low shadow-sm hover:shadow-xl transition-all duration-300"
              >
                {/* Media Container */}
                <div className="relative w-full h-80 overflow-hidden bg-surface-container">
                  <button
                    type="button"
                    aria-label={`View details for ${product.name}`}
                    onClick={() => onSelectProduct(product)}
                    className="block w-full h-full cursor-pointer text-left"
                  >
                    <BotanicalImage
                      src={product.imageUrl}
                      alt={product.imageAlt}
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    />
                  </button>

                  <span
                    className={`absolute top-3 left-3 text-[11px] tracking-[0.06em] uppercase font-medium px-2.5 py-1 rounded ${badgeClasses(
                      product.badgeTone
                    )}`}
                  >
                    {product.badgeLabel}
                  </span>

                  <button
                    type="button"
                    aria-label={`Quick add ${product.name} to bag`}
                    onClick={() => onQuickAdd(product)}
                    className={`absolute bottom-3 right-3 w-10 h-10 rounded-full flex items-center justify-center transition-colors shadow-md cursor-pointer ${
                      isAdded
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface/92 text-primary hover:bg-primary hover:text-on-primary'
                    }`}
                  >
                    {isAdded ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      <Plus className="w-5 h-5" />
                    )}
                  </button>
                </div>

                {/* Card Content */}
                <div className="p-5 sm:p-6 flex flex-col flex-grow justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between text-secondary text-[11px] uppercase tracking-[0.1em] font-medium">
                      <span className="truncate">{product.botanicalName}</span>
                      <span className="flex items-center gap-1 text-primary shrink-0 tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-primary text-primary" />
                        {product.rating.toFixed(1)} ({product.reviewCount})
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="text-left block w-full cursor-pointer"
                    >
                      <h3 className="font-display text-[22px] leading-[30px] text-primary mt-1.5 group-hover:text-tertiary-container transition-colors">
                        {product.name}
                      </h3>
                    </button>

                    <p className="text-xs leading-[19px] text-on-surface-variant mt-1.5 line-clamp-2">
                      {product.shortDescription}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-primary/5">
                    <span className="text-[18px] text-primary font-bold tabular-nums">
                      ${product.price}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="px-3 py-2 text-[11px] uppercase tracking-[0.08em] font-semibold text-primary hover:text-tertiary-container transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Ritual Notes
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickAdd(product)}
                        className="px-4 py-2 bg-primary-container text-on-primary rounded-sm text-[11px] uppercase tracking-[0.08em] font-semibold hover:bg-primary transition-colors shadow-sm cursor-pointer whitespace-nowrap"
                      >
                        {isAdded ? 'Added' : 'Add to Bag'}
                      </button>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
