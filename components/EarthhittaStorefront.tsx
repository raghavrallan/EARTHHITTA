'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import HeaderAndNav from './HeaderAndNav';
import HeroAndPhilosophy from './HeroAndPhilosophy';
import CollectionsAndCraft from './CollectionsAndCraft';
import FeaturedProducts from './FeaturedProducts';
import BotanicalAtlasAndJournal from './BotanicalAtlasAndJournal';
import SanctuaryAndFooter from './SanctuaryAndFooter';
import { AccountDrawer, CartDrawer, CartItem, OrderRecord } from './CartAndAccountDrawers';
import {
  BotanicalModal,
  JournalModal,
  PolicyModal,
  ProductDetailModal,
  SearchModal,
} from './ApothecaryModals';
import {
  BotanicalMonograph,
  JournalArticle,
  PolicyDoc,
  Product,
  ProductCategory,
  PRODUCTS,
  ProductVariant,
} from '@/data/apothecary';

const STORAGE_KEYS = {
  cart: 'earthhitta_cart_v1',
  wishlist: 'earthhitta_wishlist_v1',
  orders: 'earthhitta_orders_v1',
};

const EMPTY_ARRAY: never[] = [];
const parsedCache = new Map<string, { raw: string | null; value: unknown }>();

function usePersistedArray<T>(key: string): [T[], (updater: (prev: T[]) => T[]) => void] {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const handler = (e: Event) => {
        if (e instanceof StorageEvent && e.key !== key) return;
        onStoreChange();
      };
      window.addEventListener('storage', handler);
      window.addEventListener(`local-store:${key}`, handler);
      return () => {
        window.removeEventListener('storage', handler);
        window.removeEventListener(`local-store:${key}`, handler);
      };
    },
    [key]
  );

  const getSnapshot = useCallback((): T[] => {
    try {
      const raw = window.localStorage.getItem(key);
      const cached = parsedCache.get(key);
      if (cached && cached.raw === raw) {
        return cached.value as T[];
      }
      const parsed = raw ? (JSON.parse(raw) as T[]) : (EMPTY_ARRAY as T[]);
      parsedCache.set(key, { raw, value: parsed });
      return parsed;
    } catch {
      return EMPTY_ARRAY as T[];
    }
  }, [key]);

  const getServerSnapshot = useCallback((): T[] => EMPTY_ARRAY as T[], []);

  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setValue = useCallback(
    (updater: (prev: T[]) => T[]) => {
      const current = getSnapshot();
      const next = updater(current);
      try {
        const raw = JSON.stringify(next);
        window.localStorage.setItem(key, raw);
        parsedCache.set(key, { raw, value: next });
        window.dispatchEvent(new Event(`local-store:${key}`));
      } catch {
        // Ignore storage quota errors
      }
    },
    [key, getSnapshot]
  );

  return [value, setValue];
}

export default function EarthhittaStorefront() {
  const [activeCategory, setActiveCategory] = useState<'All' | ProductCategory>('All');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedBotanical, setSelectedBotanical] =
    useState<BotanicalMonograph | null>(null);
  const [selectedArticle, setSelectedArticle] =
    useState<JournalArticle | null>(null);
  const [activePolicy, setActivePolicy] = useState<PolicyDoc['id'] | null>(null);

  const [cart, setCart] = usePersistedArray<CartItem>(STORAGE_KEYS.cart);
  const [wishlistIds, setWishlistIds] = usePersistedArray<string>(STORAGE_KEYS.wishlist);
  const [orders, setOrders] = usePersistedArray<OrderRecord>(STORAGE_KEYS.orders);

  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!recentlyAddedId) return;
    const timer = setTimeout(() => setRecentlyAddedId(null), 1200);
    return () => clearTimeout(timer);
  }, [recentlyAddedId]);

  const scrollToSection = useCallback((sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleNavigateCategory = useCallback(
    (category: 'All' | ProductCategory) => {
      setActiveCategory(category);
      scrollToSection('featured-products');
    },
    [scrollToSection]
  );

  const handleAddToBag = useCallback(
    (product: Product, variant: ProductVariant, quantity = 1) => {
      setCart((prev) => {
        const existingIndex = prev.findIndex(
          (item) => item.variant.id === variant.id
        );
        if (existingIndex > -1) {
          const updated = [...prev];
          updated[existingIndex] = {
            ...updated[existingIndex],
            quantity: updated[existingIndex].quantity + quantity,
          };
          return updated;
        }
        return [...prev, { product, variant, quantity }];
      });
      setRecentlyAddedId(product.id);
      showToast(`Added ${product.name} (${variant.volume}) to your bag`);
    },
    [setCart, showToast]
  );

  const handleQuickAdd = useCallback(
    (product: Product) => {
      handleAddToBag(product, product.variants[0], 1);
    },
    [handleAddToBag]
  );

  const handleUpdateQuantity = useCallback(
    (variantId: string, delta: number) => {
      setCart((prev) =>
        prev
          .map((item) =>
            item.variant.id === variantId
              ? { ...item, quantity: item.quantity + delta }
              : item
          )
          .filter((item) => item.quantity > 0)
      );
    },
    [setCart]
  );

  const handleRemoveItem = useCallback(
    (variantId: string) => {
      setCart((prev) => prev.filter((item) => item.variant.id !== variantId));
    },
    [setCart]
  );

  const handleClearCart = useCallback(() => {
    setCart(() => []);
  }, [setCart]);

  const handleToggleWishlist = useCallback(
    (productId: string) => {
      setWishlistIds((prev) =>
        prev.includes(productId)
          ? prev.filter((id) => id !== productId)
          : [...prev, productId]
      );
    },
    [setWishlistIds]
  );

  const handleOrderPlaced = useCallback(
    (order: OrderRecord) => {
      setOrders((prev) => [order, ...prev]);
    },
    [setOrders]
  );

  const handleSelectProductById = useCallback((productId: string) => {
    const found = PRODUCTS.find((p) => p.id === productId);
    if (found) setSelectedProduct(found);
  }, []);

  const totalBagCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const wishlistProducts = PRODUCTS.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <HeaderAndNav
        cartCount={totalBagCount}
        isSidebarOpen={isSidebarOpen}
        onOpenSidebar={() => setIsSidebarOpen(true)}
        onCloseSidebar={() => setIsSidebarOpen(false)}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenAccount={() => setIsAccountOpen(true)}
        onNavigateCategory={handleNavigateCategory}
        onScrollToSection={scrollToSection}
        onOpenPolicy={setActivePolicy}
      />

      <main className="w-full pt-[112px] flex-1">
        <HeroAndPhilosophy
          onExploreCollection={() => scrollToSection('featured-products')}
          onScrollToPhilosophy={() => scrollToSection('brand-philosophy')}
        />

        <CollectionsAndCraft
          onSelectCollection={(category) => handleNavigateCategory(category)}
        />

        <FeaturedProducts
          products={PRODUCTS}
          activeCategory={activeCategory}
          onCategoryChange={setActiveCategory}
          onQuickAdd={handleQuickAdd}
          onSelectProduct={setSelectedProduct}
          recentlyAddedId={recentlyAddedId}
        />

        <BotanicalAtlasAndJournal
          onSelectBotanical={setSelectedBotanical}
          onSelectArticle={setSelectedArticle}
          onSelectProductById={handleSelectProductById}
        />

        <SanctuaryAndFooter
          onNavigateCategory={handleNavigateCategory}
          onScrollToSection={scrollToSection}
          onOpenPolicy={setActivePolicy}
          onOpenJournal={setSelectedArticle}
        />
      </main>

      {/* Drawers & Modals */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onOrderPlaced={handleOrderPlaced}
        onBrowseFormulations={() => handleNavigateCategory('All')}
      />

      <AccountDrawer
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        wishlistProducts={wishlistProducts}
        orders={orders}
        onSelectProduct={setSelectedProduct}
        onToggleWishlist={handleToggleWishlist}
        onQuickAdd={handleQuickAdd}
      />

      <ProductDetailModal
        product={selectedProduct}
        isWishlisted={
          selectedProduct ? wishlistIds.includes(selectedProduct.id) : false
        }
        onClose={() => setSelectedProduct(null)}
        onAddToBag={handleAddToBag}
        onToggleWishlist={handleToggleWishlist}
      />

      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectProduct={setSelectedProduct}
        onSelectBotanical={setSelectedBotanical}
        onSelectArticle={setSelectedArticle}
      />

      <BotanicalModal
        botanical={selectedBotanical}
        onClose={() => setSelectedBotanical(null)}
        onSelectProduct={setSelectedProduct}
      />

      <JournalModal
        article={selectedArticle}
        onClose={() => setSelectedArticle(null)}
        onSelectArticle={setSelectedArticle}
        onSelectProduct={setSelectedProduct}
      />

      <PolicyModal
        policyId={activePolicy}
        onClose={() => setActivePolicy(null)}
      />

      {/* Subtle Add-to-Bag Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-5 right-5 z-40 bg-primary text-on-primary px-4 py-3 rounded-lg shadow-xl flex items-center gap-3 text-xs border border-primary-fixed-dim/20"
            role="status"
            aria-live="polite"
          >
            <Check className="w-4 h-4 text-primary-fixed shrink-0" />
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => {
                setToastMessage(null);
                setIsCartOpen(true);
              }}
              className="underline font-semibold uppercase tracking-[0.06em] text-primary-fixed hover:text-on-primary ml-1 cursor-pointer whitespace-nowrap"
            >
              View Bag
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
