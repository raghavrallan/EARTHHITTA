'use client';

import {
  ArrowRight,
  Flower2,
  Leaf,
  Sparkles,
  Star,
  Trees,
  Wheat,
} from 'lucide-react';
import BotanicalImage from './BotanicalImage';
import {
  BOTANICALS,
  BotanicalMonograph,
  JOURNAL_ARTICLES,
  JournalArticle,
  TESTIMONIALS,
} from '@/data/apothecary';

interface BotanicalAtlasAndJournalProps {
  onSelectBotanical: (botanical: BotanicalMonograph) => void;
  onSelectArticle: (article: JournalArticle) => void;
  onSelectProductById: (productId: string) => void;
}

function BotanicalIcon({ name }: { name: BotanicalMonograph['iconName'] }) {
  switch (name) {
    case 'flower':
      return <Flower2 className="w-6 h-6" />;
    case 'trees':
      return <Trees className="w-6 h-6" />;
    case 'leaf':
      return <Leaf className="w-6 h-6" />;
    case 'sparkles':
      return <Sparkles className="w-6 h-6" />;
    case 'wheat':
      return <Wheat className="w-6 h-6" />;
  }
}

export default function BotanicalAtlasAndJournal({
  onSelectBotanical,
  onSelectArticle,
  onSelectProductById,
}: BotanicalAtlasAndJournalProps) {
  return (
    <>
      {/* INGREDIENT PHILOSOPHY SPOTLIGHT (INTERACTIVE BOTANICAL ATLAS) */}
      <section
        id="botanical-atlas"
        className="w-full bg-surface-container py-16 lg:py-24 px-6 md:px-10 lg:px-16 scroll-mt-28"
      >
        <div className="max-w-7xl mx-auto flex flex-col gap-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-[0.1em] text-secondary font-semibold">
                Single-Origin Terroir
              </span>
              <h2 className="font-display text-[32px] sm:text-[40px] leading-[1.18] text-primary tracking-tight mt-1 text-balance">
                Nature, In Its Most Thoughtful Form
              </h2>
            </div>
            <p className="text-sm leading-[22px] text-on-surface-variant max-w-md">
              We source directly from micro-growers who practice ancient agrarian stewardship without synthetic chemicals, artificial accelerators, or monoculture harm.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {BOTANICALS.map((botanical) => (
              <button
                key={botanical.id}
                type="button"
                onClick={() => onSelectBotanical(botanical)}
                className="group text-left bg-surface rounded-xl p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
              >
                <div className="flex flex-col gap-3">
                  <div className="w-12 h-12 rounded-full bg-secondary-container flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-on-primary transition-colors">
                    <BotanicalIcon name={botanical.iconName} />
                  </div>
                  <div>
                    <span className="text-[11px] text-tertiary-container uppercase tracking-[0.1em] font-medium block">
                      {botanical.origin}
                    </span>
                    <h3 className="font-display text-[22px] leading-[28px] text-primary mt-0.5 group-hover:text-tertiary-container transition-colors">
                      {botanical.name}
                    </h3>
                    <p className="text-[11px] text-on-surface-variant italic mt-0.5">
                      {botanical.latinName}
                    </p>
                  </div>
                  <p className="text-xs leading-[19px] text-on-surface-variant">
                    {botanical.summary}
                  </p>
                </div>

                <div className="pt-2 border-t border-primary/5 flex items-center justify-between text-[11px] uppercase tracking-[0.08em] text-primary font-semibold">
                  <span>View Monograph</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* CUSTOMER REFLECTIONS (EDITORIAL TESTIMONIALS) */}
      <section className="w-full bg-surface-container-low py-16 lg:py-24 px-6 md:px-10 lg:px-16">
        <div className="max-w-6xl mx-auto flex flex-col gap-12">
          <div className="text-center max-w-xl mx-auto">
            <span className="text-xs uppercase tracking-[0.1em] text-secondary font-semibold">
              Sensory Reflections
            </span>
            <h2 className="font-display text-[32px] sm:text-[40px] leading-[1.18] text-primary tracking-tight mt-1 text-balance">
              Honest Words from Our Patrons
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((review) => (
              <div
                key={review.id}
                className="bg-surface rounded-2xl p-6 sm:p-7 shadow-sm flex flex-col justify-between gap-6"
              >
                <div className="flex flex-col gap-3">
                  <div
                    className="flex items-center text-primary gap-0.5"
                    aria-label="5 out of 5 stars"
                  >
                    {[...Array(5)].map((_, idx) => (
                      <Star
                        key={idx}
                        className="w-4 h-4 fill-primary text-primary"
                      />
                    ))}
                  </div>
                  <p className="text-sm leading-[23px] text-on-surface italic">
                    “{review.quote}”
                  </p>
                </div>

                <div className="pt-4 border-t border-primary/5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-primary font-semibold tracking-wide">
                      {review.author}
                    </p>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                      {review.location}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectProductById(review.productId)}
                    className="text-[11px] text-tertiary-container hover:text-primary uppercase font-semibold tracking-[0.08em] transition-colors cursor-pointer shrink-0"
                  >
                    {review.productLabel}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* JOURNAL & RITUAL INSIGHTS */}
      <section
        id="botanical-journal"
        className="w-full bg-surface py-16 lg:py-24 px-6 md:px-10 lg:px-16 scroll-mt-28"
      >
        <div className="max-w-7xl mx-auto flex flex-col gap-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-[0.1em] text-secondary font-semibold">
                Botanical Journal
              </span>
              <h2 className="font-display text-[32px] sm:text-[40px] leading-[1.18] text-primary tracking-tight mt-1 text-balance">
                Readings on Rhythmic Living
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onSelectArticle(JOURNAL_ARTICLES[0])}
              className="text-xs uppercase tracking-[0.08em] font-semibold text-primary hover:text-tertiary-container flex items-center gap-1.5 transition-colors cursor-pointer w-fit"
            >
              <span>Read All Essays</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {JOURNAL_ARTICLES.map((article) => (
              <article
                key={article.id}
                className="flex flex-col gap-3.5 group"
              >
                <button
                  type="button"
                  onClick={() => onSelectArticle(article)}
                  className="text-left flex flex-col gap-3.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary rounded-xl"
                >
                  <div className="w-full h-64 rounded-xl overflow-hidden bg-surface-container relative">
                    <BotanicalImage
                      src={article.imageUrl}
                      alt={article.imageAlt}
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                      sizes="(max-width: 768px) 100vw, 33vw"
                    />
                    <span className="absolute bottom-3 left-3 bg-surface/92 backdrop-blur-md px-2.5 py-1 rounded text-primary text-[11px] font-medium">
                      {article.readTime}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-tertiary-container uppercase tracking-[0.1em] font-medium">
                      {article.category}
                    </span>
                    <h3 className="font-display text-[22px] leading-[30px] text-primary group-hover:text-tertiary-container transition-colors mt-1">
                      {article.title}
                    </h3>
                    <p className="text-xs leading-[19px] text-on-surface-variant mt-1.5 line-clamp-2">
                      {article.excerpt}
                    </p>
                  </div>
                </button>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
