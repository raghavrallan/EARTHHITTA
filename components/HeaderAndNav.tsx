'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Leaf, Search, ShoppingBag, User, X } from 'lucide-react';
import BotanicalImage from './BotanicalImage';
import { BRAND_IMAGES, PolicyDoc, ProductCategory } from '@/data/apothecary';

interface HeaderAndNavProps {
  cartCount: number;
  isSidebarOpen: boolean;
  onOpenSidebar: () => void;
  onCloseSidebar: () => void;
  onOpenCart: () => void;
  onOpenSearch: () => void;
  onOpenAccount: () => void;
  onNavigateCategory: (category: 'All' | ProductCategory) => void;
  onScrollToSection: (sectionId: string) => void;
  onOpenPolicy: (policyId: PolicyDoc['id']) => void;
}

export default function HeaderAndNav({
  cartCount,
  isSidebarOpen,
  onOpenSidebar,
  onCloseSidebar,
  onOpenCart,
  onOpenSearch,
  onOpenAccount,
  onNavigateCategory,
  onScrollToSection,
  onOpenPolicy,
}: HeaderAndNavProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isSidebarOpen) {
        onCloseSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen, onCloseSidebar]);

  useEffect(() => {
    if (isSidebarOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isSidebarOpen]);

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-40 bg-surface-container-low/92 backdrop-blur-xl transition-all duration-300 shadow-[0_1px_8px_rgba(0,0,0,0.04)] border-b border-primary/5">
        {/* Announcement Strip */}
        <div className="bg-primary-container text-on-primary text-center py-2 px-5">
          <p className="text-[11px] leading-[14px] tracking-[0.1em] uppercase font-medium">
            Handcrafted in Small Batches | Rooted in Nature — Complimentary ritual sample with all orders over $75
          </p>
        </div>

        {/* Main Header Bar */}
        <div className="h-20 w-full px-5 sm:px-8 lg:px-16 flex items-center justify-between gap-6">
          {/* Left: Hamburger Menu Trigger */}
          <div className="flex items-center">
            <button
              type="button"
              aria-label="Open Navigation Menu"
              aria-expanded={isSidebarOpen}
              onClick={onOpenSidebar}
              className="group flex items-center gap-2.5 py-2 px-1 text-primary hover:text-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors cursor-pointer"
            >
              <span className="flex flex-col justify-center items-start gap-1.5 w-6 h-5">
                <span className="w-6 h-[1.5px] bg-primary group-hover:bg-primary-container transition-all duration-200" />
                <span className="w-4 h-[1.5px] bg-primary group-hover:w-6 group-hover:bg-primary-container transition-all duration-200" />
                <span className="w-5 h-[1.5px] bg-primary group-hover:bg-primary-container transition-all duration-200" />
              </span>
              <span className="hidden sm:inline text-xs uppercase tracking-[0.08em] text-primary group-hover:text-primary-container font-semibold whitespace-nowrap shrink-0">
                Menu
              </span>
            </button>
          </div>

          {/* Center: Brand Logo & Wordmark */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-3 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary rounded"
          >
            <div className="relative h-8 w-8 shrink-0 rounded-full overflow-hidden">
              <BotanicalImage
                src={BRAND_IMAGES.logo}
                alt="EARTHHITTA Brand Logo"
                className="object-contain"
                sizes="32px"
                priority
              />
            </div>
            <span className="font-display text-[22px] sm:text-[28px] leading-[36px] text-primary tracking-tight font-medium whitespace-nowrap">
              EARTHHITTA
            </span>
          </button>

          {/* Right: Utility Actions */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <button
              type="button"
              aria-label="Search formulations and botanicals"
              onClick={onOpenSearch}
              className="text-on-surface-variant hover:text-primary transition-colors flex items-center justify-center w-10 h-10 rounded-full hover:bg-surface-container cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="Ritualist Account"
              onClick={onOpenAccount}
              className="text-on-surface-variant hover:text-primary transition-colors flex items-center justify-center w-10 h-10 rounded-full hover:bg-surface-container cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
            >
              <User className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label={`Shopping Bag with ${cartCount} items`}
              onClick={onOpenCart}
              className="relative text-on-surface-variant hover:text-primary transition-colors flex items-center justify-center w-10 h-10 rounded-full hover:bg-surface-container cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
            >
              <ShoppingBag className="w-5 h-5" />
              <span className="absolute top-0.5 right-0.5 bg-primary text-on-primary text-[10px] font-semibold w-4 h-4 rounded-full flex items-center justify-center leading-none tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* SIDEBAR DRAWER NAVIGATION */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onCloseSidebar}
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 32, stiffness: 320 }}
              className="fixed top-0 left-0 bottom-0 z-50 w-full sm:w-96 max-w-[88vw] bg-surface-container-low text-on-surface shadow-2xl flex flex-col justify-between overflow-y-auto"
              aria-label="Primary Navigation"
            >
              <div className="p-6 md:p-8 flex flex-col gap-6">
                {/* Drawer Header */}
                <div className="flex items-center justify-between pb-6 border-b border-primary/10">
                  <div className="flex items-center gap-2.5">
                    <div className="relative h-6 w-6 shrink-0 rounded-full overflow-hidden">
                      <BotanicalImage
                        src={BRAND_IMAGES.logo}
                        alt="EARTHHITTA Brand Logo"
                        className="object-contain"
                        sizes="24px"
                      />
                    </div>
                    <span className="font-display text-[22px] leading-[30px] text-primary tracking-tight font-medium">
                      EARTHHITTA
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close Navigation Menu"
                    onClick={onCloseSidebar}
                    className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Provenance Label */}
                <div className="text-[11px] uppercase tracking-[0.12em] text-secondary font-semibold">
                  Apothecary Dispensary · Harvest No. 04
                </div>

                {/* Primary Nav Links */}
                <nav className="flex flex-col gap-3.5 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-left font-display text-[22px] leading-[30px] text-primary hover:text-tertiary-container hover:translate-x-1 transition-all duration-200 cursor-pointer"
                  >
                    Home
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onNavigateCategory('All');
                    }}
                    className="text-left font-display text-[22px] leading-[30px] text-primary hover:text-tertiary-container hover:translate-x-1 transition-all duration-200 cursor-pointer"
                  >
                    Shop All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onNavigateCategory('Teas');
                    }}
                    className="text-left font-display text-[22px] leading-[30px] text-primary hover:text-tertiary-container hover:translate-x-1 transition-all duration-200 cursor-pointer"
                  >
                    Herbal Teas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onNavigateCategory('Skincare');
                    }}
                    className="text-left font-display text-[22px] leading-[30px] text-primary hover:text-tertiary-container hover:translate-x-1 transition-all duration-200 cursor-pointer"
                  >
                    Face Oils &amp; Ubtans
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onNavigateCategory('Hair & Lip');
                    }}
                    className="text-left font-display text-[22px] leading-[30px] text-primary hover:text-tertiary-container hover:translate-x-1 transition-all duration-200 cursor-pointer"
                  >
                    Hair &amp; Lip Care
                  </button>

                  <div className="h-px bg-primary/10 my-2" />

                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onScrollToSection('brand-philosophy');
                    }}
                    className="text-left text-base text-on-surface-variant hover:text-primary transition-colors py-1 cursor-pointer"
                  >
                    Our Story
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onScrollToSection('botanical-atlas');
                    }}
                    className="text-left text-base text-on-surface-variant hover:text-primary transition-colors py-1 cursor-pointer"
                  >
                    Ingredients
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onScrollToSection('botanical-journal');
                    }}
                    className="text-left text-base text-on-surface-variant hover:text-primary transition-colors py-1 cursor-pointer"
                  >
                    Journal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onOpenPolicy('contact');
                    }}
                    className="text-left text-base text-on-surface-variant hover:text-primary transition-colors py-1 cursor-pointer"
                  >
                    Contact
                  </button>
                </nav>
              </div>

              {/* Drawer Footer */}
              <div className="p-6 md:p-8 bg-surface-container/70 border-t border-primary/10 flex flex-col gap-3">
                <div className="flex items-center gap-2 text-secondary text-[11px] uppercase tracking-wider font-medium">
                  <Leaf className="w-4 h-4 shrink-0" />
                  <span>Micro-Batches of 40 · Zero Synthetics</span>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Western Ghats &amp; Himalayas, India
                </p>
                <div className="flex items-center gap-4 pt-1 text-[11px] uppercase tracking-widest text-on-surface-variant">
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onScrollToSection('botanical-journal');
                    }}
                    className="hover:text-primary transition-colors cursor-pointer"
                  >
                    Journal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onOpenPolicy('faq');
                    }}
                    className="hover:text-primary transition-colors cursor-pointer"
                  >
                    Care FAQ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSidebar();
                      onOpenPolicy('shipping');
                    }}
                    className="hover:text-primary transition-colors cursor-pointer"
                  >
                    Dispatch
                  </button>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
