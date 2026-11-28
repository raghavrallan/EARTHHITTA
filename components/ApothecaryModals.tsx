'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Heart,
  Minus,
  Plus,
  Search,
  Star,
  X,
} from 'lucide-react';
import BotanicalImage from './BotanicalImage';
import {
  BOTANICALS,
  BotanicalMonograph,
  JOURNAL_ARTICLES,
  JournalArticle,
  POLICY_DOCS,
  PolicyDoc,
  Product,
  ProductVariant,
  PRODUCTS,
} from '@/data/apothecary';

/* -------------------------------------------------------------------------- */
/* PRODUCT DETAIL MODAL (PDP)                                                 */
/* -------------------------------------------------------------------------- */
interface ProductDetailModalProps {
  product: Product | null;
  isWishlisted: boolean;
  onClose: () => void;
  onAddToBag: (product: Product, variant: ProductVariant, quantity: number) => void;
  onToggleWishlist: (productId: string) => void;
}

export function ProductDetailModal({
  product,
  isWishlisted,
  onClose,
  onAddToBag,
  onToggleWishlist,
}: ProductDetailModalProps) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && product) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [product, onClose]);

  return (
    <AnimatePresence>
      {product && (
        <ProductDetailContent
          key={product.id}
          product={product}
          isWishlisted={isWishlisted}
          onClose={onClose}
          onAddToBag={onAddToBag}
          onToggleWishlist={onToggleWishlist}
        />
      )}
    </AnimatePresence>
  );
}

function ProductDetailContent({
  product,
  isWishlisted,
  onClose,
  onAddToBag,
  onToggleWishlist,
}: {
  product: Product;
  isWishlisted: boolean;
  onClose: () => void;
  onAddToBag: (product: Product, variant: ProductVariant, quantity: number) => void;
  onToggleWishlist: (productId: string) => void;
}) {
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant>(
    product.variants[0]
  );
  const [quantity, setQuantity] = useState(1);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        aria-hidden="true"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 12 }}
        transition={{ duration: 0.2 }}
        className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-surface rounded-2xl shadow-2xl grid grid-cols-1 md:grid-cols-12"
        role="dialog"
        aria-modal="true"
        aria-label={product.name}
      >
        <button
          type="button"
          aria-label="Close formulation details"
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-surface/90 backdrop-blur-md flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-colors shadow-sm cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left Column: Sticky Photography */}
        <div className="md:col-span-6 relative min-h-[320px] md:min-h-[540px] bg-surface-container">
          <BotanicalImage
            src={product.imageUrl}
            alt={product.imageAlt}
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 50vw"
          />
          <span className="absolute top-4 left-4 bg-primary text-on-primary text-[11px] uppercase tracking-[0.08em] font-medium px-3 py-1 rounded">
            {product.batchNumber} · {product.unitsRemaining} / 40 Remaining
          </span>
        </div>

        {/* Right Column: Contiguous Purchase & Ritual Module */}
        <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.1em] text-secondary font-semibold pr-8">
              <span>{product.botanicalName}</span>
              <span className="flex items-center gap-1 text-primary tabular-nums">
                <Star className="w-3.5 h-3.5 fill-primary text-primary" />
                {product.rating.toFixed(1)} ({product.reviewCount})
              </span>
            </div>

            <div>
              <h2 className="font-display text-3xl text-primary leading-tight">
                {product.name}
              </h2>
              <p className="text-xl font-bold text-primary mt-2 tabular-nums">
                ${selectedVariant.price}
              </p>
            </div>

            <p className="text-sm leading-relaxed text-on-surface-variant">
              {product.fullDescription}
            </p>

            {/* Variant Selector */}
            <div>
              <span className="block text-[11px] uppercase tracking-[0.08em] text-primary font-semibold mb-2">
                Select Vessel Size
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {product.variants.map((variant) => {
                  const isSelected = selectedVariant.id === variant.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => setSelectedVariant(variant)}
                      className={`p-3 rounded-sm border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-low text-on-surface border-primary/15 hover:border-primary/40'
                      }`}
                    >
                      <span className="block text-xs font-semibold">
                        {variant.label}
                      </span>
                      <span
                        className={`block text-[11px] mt-0.5 tabular-nums ${
                          isSelected
                            ? 'text-primary-fixed-dim'
                            : 'text-on-surface-variant'
                        }`}
                      >
                        ${variant.price}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Key Botanicals & Dosha */}
            <div className="pt-2 border-t border-primary/10 flex flex-col gap-2 text-xs">
              <div>
                <span className="font-semibold text-primary">
                  Key Botanicals:{' '}
                </span>
                <span className="text-on-surface-variant">
                  {product.keyBotanicals.join(' · ')}
                </span>
              </div>
              <div>
                <span className="font-semibold text-primary">
                  Dosha Affinity:{' '}
                </span>
                <span className="text-on-surface-variant">
                  {product.doshaAffinity}
                </span>
              </div>
              <div>
                <span className="font-semibold text-primary">
                  Daily Ritual:{' '}
                </span>
                <span className="text-on-surface-variant">
                  {product.ritualUsage}
                </span>
              </div>
            </div>
          </div>

          {/* Action Row */}
          <div className="pt-4 border-t border-primary/10 flex items-center gap-3">
            <div className="inline-flex items-center border border-primary/20 rounded-sm bg-surface-container-low">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-10 h-11 flex items-center justify-center text-primary hover:bg-surface-container transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-8 text-center text-sm font-semibold tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => q + 1)}
                className="w-10 h-11 flex items-center justify-center text-primary hover:bg-surface-container transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onAddToBag(product, selectedVariant, quantity);
                onClose();
              }}
              className="flex-1 h-11 bg-primary-container text-on-primary text-xs font-semibold uppercase tracking-[0.08em] rounded-sm hover:bg-primary transition-colors shadow-sm cursor-pointer"
            >
              Add to Bag · ${selectedVariant.price * quantity}
            </button>

            <button
              type="button"
              aria-label={
                isWishlisted ? 'Remove from saved rituals' : 'Save ritual'
              }
              onClick={() => onToggleWishlist(product.id)}
              className={`w-11 h-11 rounded-sm border flex items-center justify-center transition-colors cursor-pointer ${
                isWishlisted
                  ? 'bg-tertiary-fixed border-tertiary-container text-tertiary-container'
                  : 'border-primary/20 text-primary hover:bg-surface-container'
              }`}
            >
              <Heart
                className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`}
              />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* SEARCH MODAL                                                               */
/* -------------------------------------------------------------------------- */
interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onSelectBotanical: (botanical: BotanicalMonograph) => void;
  onSelectArticle: (article: JournalArticle) => void;
}

export function SearchModal({
  isOpen,
  onClose,
  onSelectProduct,
  onSelectBotanical,
  onSelectArticle,
}: SearchModalProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const q = query.trim().toLowerCase();

  const matchingProducts = PRODUCTS.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.botanicalName.toLowerCase().includes(q) ||
      p.shortDescription.toLowerCase().includes(q) ||
      p.keyBotanicals.some((b) => b.toLowerCase().includes(q))
  );

  const matchingBotanicals = BOTANICALS.filter(
    (b) =>
      !q ||
      b.name.toLowerCase().includes(q) ||
      b.latinName.toLowerCase().includes(q) ||
      b.origin.toLowerCase().includes(q)
  );

  const matchingArticles = JOURNAL_ARTICLES.filter(
    (a) =>
      !q ||
      a.title.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q) ||
      a.excerpt.toLowerCase().includes(q)
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-sm"
            aria-hidden="true"
          />
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-2xl bg-surface rounded-2xl shadow-2xl overflow-hidden border border-primary/10"
            role="dialog"
            aria-modal="true"
            aria-label="Search Apothecary"
          >
            <div className="p-4 sm:p-5 bg-surface-container-low border-b border-primary/10 flex items-center gap-3">
              <Search className="w-5 h-5 text-secondary shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search formulations, saffron, tulsi, ubtan, essays..."
                className="flex-1 bg-transparent text-base text-primary placeholder:text-outline focus:outline-none"
              />
              <button
                type="button"
                aria-label="Close search"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-5 flex flex-col gap-6">
              {matchingProducts.length === 0 &&
              matchingBotanicals.length === 0 &&
              matchingArticles.length === 0 ? (
                <p className="text-sm text-on-surface-variant text-center py-8">
                  No formulations or botanical monographs matched “{query}”.
                </p>
              ) : (
                <>
                  {matchingProducts.length > 0 && (
                    <div>
                      <h3 className="text-[11px] uppercase tracking-[0.1em] text-secondary font-semibold mb-2.5">
                        Formulations
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {matchingProducts.map((product) => (
                          <button
                            key={product.id}
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectProduct(product);
                            }}
                            className="p-2.5 rounded-lg bg-surface-container-low hover:bg-surface-container transition-colors flex items-center gap-3 text-left cursor-pointer"
                          >
                            <div className="relative w-12 h-12 rounded overflow-hidden shrink-0">
                              <BotanicalImage
                                src={product.imageUrl}
                                alt={product.name}
                                className="object-cover"
                                sizes="48px"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-display text-sm text-primary truncate">
                                {product.name}
                              </p>
                              <p className="text-[11px] text-on-surface-variant tabular-nums">
                                {product.category} · ${product.price}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {matchingBotanicals.length > 0 && (
                    <div>
                      <h3 className="text-[11px] uppercase tracking-[0.1em] text-secondary font-semibold mb-2">
                        Single-Origin Botanicals
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {matchingBotanicals.map((botanical) => (
                          <button
                            key={botanical.id}
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectBotanical(botanical);
                            }}
                            className="px-3.5 py-2 rounded-sm bg-surface-container-low hover:bg-primary hover:text-on-primary text-xs text-primary transition-colors cursor-pointer"
                          >
                            {botanical.name} · {botanical.origin}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {matchingArticles.length > 0 && (
                    <div>
                      <h3 className="text-[11px] uppercase tracking-[0.1em] text-secondary font-semibold mb-2">
                        Journal Essays
                      </h3>
                      <div className="flex flex-col gap-2">
                        {matchingArticles.map((article) => (
                          <button
                            key={article.id}
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectArticle(article);
                            }}
                            className="p-3 rounded-lg bg-surface-container-low hover:bg-surface-container text-left transition-colors cursor-pointer"
                          >
                            <span className="text-[11px] uppercase tracking-[0.08em] text-tertiary-container font-medium">
                              {article.category} · {article.readTime}
                            </span>
                            <p className="font-display text-base text-primary mt-0.5">
                              {article.title}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* -------------------------------------------------------------------------- */
/* BOTANICAL MONOGRAPH MODAL                                                  */
/* -------------------------------------------------------------------------- */
interface BotanicalModalProps {
  botanical: BotanicalMonograph | null;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
}

export function BotanicalModal({
  botanical,
  onClose,
  onSelectProduct,
}: BotanicalModalProps) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && botanical) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [botanical, onClose]);

  const linkedProducts = botanical
    ? PRODUCTS.filter((p) => botanical.relatedProductIds.includes(p.id))
    : [];

  return (
    <AnimatePresence>
      {botanical && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-sm"
            aria-hidden="true"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-xl bg-surface rounded-2xl shadow-2xl p-6 sm:p-8 border border-primary/10"
            role="dialog"
            aria-modal="true"
            aria-label={`${botanical.name} Monograph`}
          >
            <button
              type="button"
              aria-label="Close botanical monograph"
              onClick={onClose}
              className="absolute top-5 right-5 w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <span className="text-[11px] uppercase tracking-[0.1em] text-tertiary-container font-semibold">
              Single-Origin Monograph · {botanical.origin}
            </span>
            <h2 className="font-display text-3xl text-primary mt-1">
              {botanical.name}
            </h2>
            <p className="text-sm italic text-on-surface-variant">
              {botanical.latinName}
            </p>

            <p className="text-sm leading-relaxed text-on-surface mt-4">
              {botanical.summary}
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-surface-container-low border border-primary/10 text-xs">
              <div>
                <span className="uppercase tracking-[0.08em] text-secondary font-semibold block">
                  Harvest Window
                </span>
                <p className="text-on-surface mt-1">{botanical.harvestWindow}</p>
              </div>
              <div>
                <span className="uppercase tracking-[0.08em] text-secondary font-semibold block">
                  Extraction Method
                </span>
                <p className="text-on-surface mt-1">{botanical.extractionMethod}</p>
              </div>
              <div>
                <span className="uppercase tracking-[0.08em] text-secondary font-semibold block">
                  Active Phytonutrients
                </span>
                <p className="text-on-surface mt-1">{botanical.phytonutrients}</p>
              </div>
              <div>
                <span className="uppercase tracking-[0.08em] text-secondary font-semibold block">
                  Ayurvedic Action
                </span>
                <p className="text-on-surface mt-1">{botanical.ayurvedicAction}</p>
              </div>
            </div>

            {linkedProducts.length > 0 && (
              <div className="mt-6">
                <h3 className="text-[11px] uppercase tracking-[0.1em] text-primary font-semibold mb-2.5">
                  Formulated With {botanical.name}
                </h3>
                <div className="flex flex-col gap-2">
                  {linkedProducts.map((product) => (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProduct(product);
                      }}
                      className="p-3 rounded-lg bg-surface-container-low hover:bg-surface-container transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative w-11 h-11 rounded overflow-hidden shrink-0">
                          <BotanicalImage
                            src={product.imageUrl}
                            alt={product.name}
                            className="object-cover"
                            sizes="44px"
                          />
                        </div>
                        <div>
                          <p className="font-display text-base text-primary">
                            {product.name}
                          </p>
                          <p className="text-xs text-on-surface-variant tabular-nums">
                            ${product.price} · {product.shortVolume}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-primary shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* -------------------------------------------------------------------------- */
/* JOURNAL READER MODAL                                                       */
/* -------------------------------------------------------------------------- */
interface JournalModalProps {
  article: JournalArticle | null;
  onClose: () => void;
  onSelectArticle: (article: JournalArticle) => void;
  onSelectProduct: (product: Product) => void;
}

export function JournalModal({
  article,
  onClose,
  onSelectArticle,
  onSelectProduct,
}: JournalModalProps) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && article) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [article, onClose]);

  const featuredProduct = article
    ? PRODUCTS.find((p) => p.id === article.featuredProductId)
    : null;

  return (
    <AnimatePresence>
      {article && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            aria-hidden="true"
          />
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-surface rounded-2xl shadow-2xl border border-primary/10"
            role="dialog"
            aria-modal="true"
            aria-label={article.title}
          >
            {/* Essay Switcher Bar */}
            <div className="sticky top-0 z-20 px-6 py-4 bg-surface-container-low/95 backdrop-blur-md border-b border-primary/10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 overflow-x-auto">
                {JOURNAL_ARTICLES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectArticle(item)}
                    className={`px-3 py-1.5 rounded-full text-[11px] uppercase tracking-[0.06em] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      item.id === article.id
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container text-on-surface-variant hover:text-primary'
                    }`}
                  >
                    {item.category}
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-label="Close journal essay"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 sm:p-10">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.1em] text-tertiary-container font-semibold">
                <span>{article.category}</span>
                <span aria-hidden="true">·</span>
                <span>{article.readTime}</span>
                <span aria-hidden="true">·</span>
                <span className="text-on-surface-variant">{article.publishedDate}</span>
              </div>

              <h2 className="font-display text-3xl sm:text-4xl text-primary leading-tight mt-2 text-balance">
                {article.title}
              </h2>
              <p className="text-xs text-on-surface-variant mt-2">
                By {article.author}
              </p>

              <div className="relative w-full h-64 sm:h-80 rounded-xl overflow-hidden my-6 bg-surface-container">
                <BotanicalImage
                  src={article.imageUrl}
                  alt={article.imageAlt}
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 768px"
                />
              </div>

              <div className="flex flex-col gap-4 text-base leading-[27px] text-on-surface">
                {article.paragraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>

              {featuredProduct && (
                <div className="mt-8 p-5 rounded-xl bg-surface-container-low border border-primary/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="relative w-16 h-16 rounded-lg overflow-hidden shrink-0">
                      <BotanicalImage
                        src={featuredProduct.imageUrl}
                        alt={featuredProduct.name}
                        className="object-cover"
                        sizes="64px"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold">
                        Companion Formulation
                      </span>
                      <h3 className="font-display text-xl text-primary">
                        {featuredProduct.name}
                      </h3>
                      <p className="text-xs text-on-surface-variant tabular-nums">
                        ${featuredProduct.price} · {featuredProduct.shortVolume}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectProduct(featuredProduct);
                    }}
                    className="px-5 py-2.5 bg-primary-container text-on-primary text-xs font-semibold uppercase tracking-[0.08em] rounded-sm hover:bg-primary transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Explore Ritual
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* -------------------------------------------------------------------------- */
/* POLICY & CONCIERGE MODAL                                                  */
/* -------------------------------------------------------------------------- */
interface PolicyModalProps {
  policyId: PolicyDoc['id'] | null;
  onClose: () => void;
}

export function PolicyModal({ policyId, onClose }: PolicyModalProps) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && policyId) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [policyId, onClose]);

  const doc = policyId ? POLICY_DOCS[policyId] : null;

  return (
    <AnimatePresence>
      {doc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-sm"
            aria-hidden="true"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-xl bg-surface rounded-2xl shadow-2xl p-6 sm:p-8 border border-primary/10"
            role="dialog"
            aria-modal="true"
            aria-label={doc.title}
          >
            <button
              type="button"
              aria-label="Close document"
              onClick={onClose}
              className="absolute top-5 right-5 w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <span className="text-[11px] uppercase tracking-[0.1em] text-secondary font-semibold">
              EARTHHITTA Dispensary
            </span>
            <h2 className="font-display text-3xl text-primary mt-1">
              {doc.title}
            </h2>
            <p className="text-sm text-on-surface-variant mt-1">{doc.subtitle}</p>

            <div className="mt-6 flex flex-col gap-5">
              {doc.sections.map((section) => (
                <div
                  key={section.heading}
                  className="p-4 rounded-xl bg-surface-container-low border border-primary/10"
                >
                  <h3 className="text-xs uppercase tracking-[0.08em] text-primary font-semibold">
                    {section.heading}
                  </h3>
                  <p className="text-sm leading-relaxed text-on-surface-variant mt-1.5">
                    {section.body}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
