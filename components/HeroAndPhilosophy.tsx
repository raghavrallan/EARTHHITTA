'use client';

import { motion } from 'motion/react';
import { ArrowRight, BadgeCheck, Droplets, Flower2, Leaf } from 'lucide-react';
import BotanicalImage from './BotanicalImage';
import { BRAND_IMAGES } from '@/data/apothecary';

interface HeroAndPhilosophyProps {
  onExploreCollection: () => void;
  onScrollToPhilosophy: () => void;
}

export default function HeroAndPhilosophy({
  onExploreCollection,
  onScrollToPhilosophy,
}: HeroAndPhilosophyProps) {
  return (
    <>
      {/* HERO SECTION */}
      <section className="relative w-full overflow-hidden bg-surface-container-low min-h-[780px] lg:min-h-[880px] flex items-center">
        {/* Atmospheric Ambient Background Visual */}
        <div className="absolute inset-0 z-0">
          <div className="relative w-full h-full">
            <BotanicalImage
              src={BRAND_IMAGES.hero}
              alt="Editorial still life of amber glass dropper bottles, ceramic bowl of raw herbal paste ubtan, brass scoop, holy tulsi leaves and dried damask rose petals in warm golden light."
              className="object-cover brightness-[0.92] saturate-[0.90]"
              sizes="100vw"
              priority
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-surface/95 via-surface/78 to-transparent lg:w-3/4" />
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent" />
        </div>

        {/* Hero Content Container */}
        <div className="relative z-10 w-full px-6 md:px-10 lg:px-16 py-16 lg:py-24 flex flex-col justify-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-2xl"
          >
            {/* Botanical Provenance Line */}
            <div className="inline-flex items-center gap-2.5 text-[11px] uppercase tracking-[0.12em] text-primary/90 font-medium mb-5">
              <span>Apothecary Reserve</span>
              <span aria-hidden="true" className="text-outline-variant">
                ·
              </span>
              <span>Harvest No. 04</span>
              <span aria-hidden="true" className="text-outline-variant">
                ·
              </span>
              <span className="text-secondary font-semibold">100% Homegrown</span>
            </div>

            {/* Grand Serif Headline */}
            <h1 className="font-display text-[42px] leading-[1.08] sm:text-[56px] sm:leading-[64px] text-primary tracking-[-0.02em] mb-5 text-balance">
              Nature’s Wisdom.
              <br />
              <span className="italic font-normal text-primary-container">
                Crafted with Love.
              </span>
            </h1>

            {/* Editorial Tagline */}
            <p className="text-base sm:text-[17px] leading-[27px] text-on-surface-variant mb-8 max-w-xl">
              Discover thoughtfully handcrafted herbal teas, traditional skincare, and botanical rituals inspired by generations of time-honored Ayurvedic reverence.
            </p>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onExploreCollection}
                className="inline-flex items-center justify-center px-8 py-3.5 bg-primary-container text-on-primary text-xs font-semibold uppercase tracking-[0.08em] rounded-sm shadow-md hover:bg-primary transition-all duration-200 hover:shadow-lg active:scale-[0.99] cursor-pointer whitespace-nowrap"
              >
                Explore Our Collection
              </button>
              <button
                type="button"
                onClick={onScrollToPhilosophy}
                className="inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-tertiary-container hover:text-primary transition-colors group cursor-pointer whitespace-nowrap"
              >
                <span>Our Living Heritage</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>

            {/* Sensory Footnote */}
            <div className="mt-12 pt-5 border-t border-primary/10 flex flex-wrap items-center gap-x-7 gap-y-3 text-on-surface-variant text-[11px] uppercase tracking-[0.1em] font-medium">
              <div className="flex items-center gap-2">
                <BadgeCheck className="w-4 h-4 text-secondary shrink-0" />
                <span>Micro-Batches of 40</span>
              </div>
              <div className="flex items-center gap-2">
                <Leaf className="w-4 h-4 text-secondary shrink-0" />
                <span>Raw Whole Botanicals</span>
              </div>
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-secondary shrink-0" />
                <span>21-Day Slow Maceration</span>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Floating Provenance Accent */}
        <div className="absolute bottom-8 right-8 lg:right-16 hidden md:flex items-center gap-3.5 px-4 py-3.5 rounded-lg bg-surface-container-high/92 backdrop-blur-md shadow-lg max-w-xs border border-primary/5">
          <div className="w-10 h-10 rounded-full bg-secondary-container flex items-center justify-center text-primary shrink-0">
            <Flower2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-primary font-semibold">
              Hand-Poured in Kerala
            </p>
            <p className="text-xs text-on-surface-variant leading-snug mt-0.5">
              Fresh botanical oils infused in seasonal lunar cycles.
            </p>
          </div>
        </div>
      </section>

      {/* BRAND PHILOSOPHY / INTENTION */}
      <section
        id="brand-philosophy"
        className="w-full bg-surface-container py-16 lg:py-24 px-6 md:px-10 lg:px-16"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column: Intention Monologue */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            <span className="text-xs uppercase tracking-[0.1em] text-tertiary-container font-semibold">
              The Philosophy
            </span>
            <h2 className="font-display text-[32px] sm:text-[40px] leading-[1.18] text-primary tracking-tight text-balance">
              Rooted in Tradition.
              <br />
              <span className="italic font-normal">Made with Intention.</span>
            </h2>
            <p className="text-base leading-[26px] text-on-surface-variant">
              We don’t believe in rushing nature. Industrial cosmetics demand sterile shelf lives and high-temperature flash pasteurization that depletes raw botanicals. At Earthhitta, remedies are prepared in deliberate, micro-batches of strictly forty bottles—honoring centuries of Vedic alchemy and unhurried natural rhythms.
            </p>

            {/* Founder Quote Card */}
            <div className="p-6 sm:p-8 rounded-xl bg-surface-container-low shadow-sm flex flex-col gap-3 relative overflow-hidden mt-2">
              <span
                aria-hidden="true"
                className="font-display text-6xl text-primary/10 absolute -top-2 right-5 pointer-events-none select-none"
              >
                “
              </span>
              <p className="font-display text-[20px] sm:text-[22px] leading-[30px] text-primary italic">
                “When you touch a plant with patience, it gives back its life force entirely. That is the soul of true apothecary.”
              </p>
              <div className="flex items-center gap-3 pt-2">
                <div className="w-9 h-9 rounded-full bg-primary-container text-on-primary font-display flex items-center justify-center text-sm shrink-0">
                  A
                </div>
                <div>
                  <p className="text-xs text-primary font-semibold tracking-wide">
                    Ananya Varma
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    Founder &amp; Master Herbalist
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Tactile Materiality Card */}
          <div className="lg:col-span-5 relative">
            <div className="w-full rounded-2xl overflow-hidden shadow-xl bg-surface-container-high p-3">
              <div className="relative w-full h-[380px] sm:h-[420px] rounded-xl overflow-hidden">
                <BotanicalImage
                  src={BRAND_IMAGES.philosophy}
                  alt="Artisan clay tea bowl filled with loose dried chamomile, cardamom pods, cinnamon bark sticks, and deep red hibiscus leaves beside an apothecary glass jar."
                  className="object-cover"
                  sizes="(max-width: 1024px) 100vw, 42vw"
                />
              </div>
            </div>

            {/* Offset Stat Plaque */}
            <div className="-mt-8 ml-6 relative z-10 inline-block bg-primary text-on-primary px-6 py-4 rounded-lg shadow-lg">
              <p className="font-display text-[28px] leading-[34px] tracking-tight tabular-nums">
                100%
              </p>
              <p className="text-[11px] uppercase tracking-[0.1em] text-primary-fixed-dim mt-0.5">
                Cold-Infused Whole Plants
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
