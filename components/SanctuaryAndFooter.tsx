'use client';

import { FormEvent, useState } from 'react';
import { Check } from 'lucide-react';
import {
  JOURNAL_ARTICLES,
  JournalArticle,
  PolicyDoc,
  ProductCategory,
} from '@/data/apothecary';

interface SanctuaryAndFooterProps {
  onNavigateCategory: (category: 'All' | ProductCategory) => void;
  onScrollToSection: (sectionId: string) => void;
  onOpenPolicy: (policyId: PolicyDoc['id']) => void;
  onOpenJournal: (article: JournalArticle) => void;
}

export default function SanctuaryAndFooter({
  onNavigateCategory,
  onScrollToSection,
  onOpenPolicy,
  onOpenJournal,
}: SanctuaryAndFooterProps) {
  const [heroEmail, setHeroEmail] = useState('');
  const [heroSubscribed, setHeroSubscribed] = useState(false);

  const [footerEmail, setFooterEmail] = useState('');
  const [footerSubscribed, setFooterSubscribed] = useState(false);

  const handleHeroSubscribe = (e: FormEvent) => {
    e.preventDefault();
    if (!heroEmail.trim()) return;
    setHeroSubscribed(true);
    setHeroEmail('');
  };

  const handleFooterSubscribe = (e: FormEvent) => {
    e.preventDefault();
    if (!footerEmail.trim()) return;
    setFooterSubscribed(true);
    setFooterEmail('');
  };

  return (
    <>
      {/* NEWSLETTER / COMMUNITY SANCTUARY */}
      <section className="w-full bg-primary text-on-primary py-16 lg:py-24 px-6 md:px-10 lg:px-16 relative overflow-hidden">
        <div className="max-w-4xl mx-auto flex flex-col items-center text-center gap-4 relative z-10">
          <span className="text-xs uppercase tracking-[0.1em] text-primary-fixed-dim font-semibold">
            Join the Botanical Sanctuary
          </span>
          <h2 className="font-display text-[34px] sm:text-[42px] leading-[1.16] tracking-tight text-balance">
            Stay Close to Nature
          </h2>
          <p className="text-base leading-[26px] text-primary-fixed-dim max-w-xl">
            Discover thoughtful rituals, harvest drop schedules, private herbalist consultations, and a little quiet inspiration for everyday grounded living.
          </p>

          {heroSubscribed ? (
            <div className="mt-4 inline-flex items-center gap-2.5 px-6 py-3.5 rounded-sm bg-primary-container text-primary-fixed border border-primary-fixed-dim/25 text-sm">
              <Check className="w-4 h-4 shrink-0" />
              <span>
                Welcome to Earthhitta. Check your inbox for our seasonal ritual guide.
              </span>
            </div>
          ) : (
            <form
              onSubmit={handleHeroSubscribe}
              className="w-full max-w-md flex flex-col sm:flex-row gap-2.5 mt-4"
            >
              <label htmlFor="sanctuary-email" className="sr-only">
                Email address
              </label>
              <input
                id="sanctuary-email"
                type="email"
                required
                value={heroEmail}
                onChange={(e) => setHeroEmail(e.target.value)}
                placeholder="Enter your email address"
                className="flex-grow px-5 py-3 rounded-sm bg-surface text-on-surface placeholder:text-outline text-sm focus:outline-2 focus:outline-primary-fixed"
              />
              <button
                type="submit"
                className="px-8 py-3 bg-tertiary-container text-on-tertiary-container hover:bg-tertiary hover:text-on-tertiary transition-colors text-xs font-semibold uppercase tracking-[0.08em] rounded-sm shrink-0 shadow-md cursor-pointer"
              >
                Subscribe
              </button>
            </form>
          )}

          <p className="text-[11px] text-primary-fixed-dim/75 mt-2">
            We respect your silence. Zero spam, only mindful dispatches timed to lunar harvest drops.
          </p>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="w-full bg-surface-container-low text-on-surface pt-16 pb-10">
        <div className="w-full px-6 md:px-10 lg:px-16">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 mb-14 pb-14 border-b border-primary/10">
            {/* Brand Column */}
            <div className="flex flex-col gap-4">
              <span className="font-display text-[22px] leading-[30px] text-primary tracking-tight font-medium">
                EARTHHITTA
              </span>
              <p className="text-sm leading-[22px] text-on-surface-variant max-w-sm">
                Handcrafted with timeless botanical wisdom. Small-batch ayurvedic preparations, uncompromised single-origin sourcing, and tactile luxury formulated for discerning modern rituals.
              </p>
              <div className="mt-2">
                <span className="text-[11px] text-tertiary uppercase tracking-[0.1em] font-semibold block mb-1">
                  Apothecary Origin
                </span>
                <span className="text-sm text-on-surface-variant">
                  Western Ghats &amp; Himalayas, India
                </span>
              </div>
            </div>

            {/* Shop Formulations */}
            <div className="flex flex-col gap-4">
              <h4 className="text-xs uppercase tracking-[0.08em] text-primary font-semibold">
                Shop Formulations
              </h4>
              <ul className="flex flex-col gap-2.5">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateCategory('Teas')}
                    className="text-sm text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                  >
                    Mind &amp; Gut Teas
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateCategory('Skincare')}
                    className="text-sm text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                  >
                    Face Oils &amp; Ubtans
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateCategory('Hair & Lip')}
                    className="text-sm text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                  >
                    Hair &amp; Lip Care
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateCategory('All')}
                    className="text-sm text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                  >
                    All Small-Batch Formulations
                  </button>
                </li>
              </ul>
            </div>

            {/* Botanical Wisdom */}
            <div className="flex flex-col gap-4">
              <h4 className="text-xs uppercase tracking-[0.08em] text-primary font-semibold">
                Botanical Wisdom
              </h4>
              <ul className="flex flex-col gap-2.5">
                <li>
                  <button
                    type="button"
                    onClick={() => onScrollToSection('botanical-atlas')}
                    className="text-sm text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                  >
                    Ingredients &amp; Provenance
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onScrollToSection('brand-philosophy')}
                    className="text-sm text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                  >
                    Ayurvedic Rationale
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenJournal(JOURNAL_ARTICLES[1])}
                    className="text-sm text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                  >
                    Micro-Batch Craftsmanship
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenJournal(JOURNAL_ARTICLES[2])}
                    className="text-sm text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                  >
                    Abhyanga Daily Practice
                  </button>
                </li>
              </ul>
            </div>

            {/* Stay Close to Nature */}
            <div className="flex flex-col gap-4">
              <h4 className="text-xs uppercase tracking-[0.08em] text-primary font-semibold">
                Stay Close to Nature
              </h4>
              <p className="text-sm leading-[22px] text-on-surface-variant">
                Receive notes on traditional herbal harvests, seasonal botanical drops, and conscious living.
              </p>

              {footerSubscribed ? (
                <div className="flex items-center gap-2 text-xs text-primary font-medium bg-secondary-container/60 px-3.5 py-2.5 rounded-sm">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Subscribed to lunar harvest dispatches.</span>
                </div>
              ) : (
                <form
                  onSubmit={handleFooterSubscribe}
                  className="flex flex-col sm:flex-row gap-2 mt-1"
                >
                  <label htmlFor="footer-email" className="sr-only">
                    Your email address
                  </label>
                  <input
                    id="footer-email"
                    type="email"
                    required
                    value={footerEmail}
                    onChange={(e) => setFooterEmail(e.target.value)}
                    placeholder="Your email address"
                    className="bg-surface-container px-4 py-2 text-on-surface placeholder:text-outline text-sm rounded-sm focus:outline-2 focus:outline-primary flex-grow"
                  />
                  <button
                    type="submit"
                    className="bg-primary-container text-on-primary px-5 py-2 text-xs font-semibold uppercase tracking-[0.08em] rounded-sm hover:bg-primary transition-colors shrink-0 cursor-pointer"
                  >
                    Join
                  </button>
                </form>
              )}

              <div className="mt-2">
                <h5 className="text-[11px] text-on-surface-variant uppercase tracking-[0.1em] mb-2">
                  Follow The Botanical Journal
                </h5>
                <div className="flex items-center gap-5 text-on-surface-variant">
                  <button
                    type="button"
                    onClick={() => onScrollToSection('botanical-journal')}
                    className="text-xs uppercase tracking-[0.08em] font-semibold hover:text-primary cursor-pointer transition-colors"
                  >
                    Essays
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPolicy('contact')}
                    className="text-xs uppercase tracking-[0.08em] font-semibold hover:text-primary cursor-pointer transition-colors"
                  >
                    Concierge
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-on-surface-variant text-[11px]">
            <p>© 2025 EARTHHITTA Botanical Apothecary. All rights reserved.</p>
            <div className="flex flex-wrap items-center justify-center gap-6">
              <button
                type="button"
                onClick={() => onOpenPolicy('shipping')}
                className="hover:text-primary cursor-pointer transition-colors"
              >
                Shipping &amp; Returns
              </button>
              <button
                type="button"
                onClick={() => onOpenPolicy('faq')}
                className="hover:text-primary cursor-pointer transition-colors"
              >
                Concierge FAQs
              </button>
              <button
                type="button"
                onClick={() => onOpenPolicy('privacy')}
                className="hover:text-primary cursor-pointer transition-colors"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onOpenPolicy('terms')}
                className="hover:text-primary cursor-pointer transition-colors"
              >
                Terms of Ritual
              </button>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
