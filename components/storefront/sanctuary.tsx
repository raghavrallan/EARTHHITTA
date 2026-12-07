import { NewsletterForm } from "@/components/storefront/newsletter-form";
import type { HomeContent } from "@/lib/types";

interface SanctuaryProps {
  sanctuary: HomeContent["sanctuary"];
}

export function Sanctuary({ sanctuary }: SanctuaryProps) {
  return (
    <section id="sanctuary" className="relative overflow-hidden bg-primary px-5 py-16 text-on-primary md:px-10 lg:px-16 lg:py-24">
      <div className="pointer-events-none absolute -right-20 -bottom-20 h-96 w-96 text-on-primary opacity-5">
        <svg className="h-full w-full" fill="currentColor" viewBox="0 0 200 200" aria-hidden="true">
          <path d="M100 0 C120 50 150 80 200 100 C150 120 120 150 100 200 C80 150 50 120 0 100 C50 80 80 50 100 0 Z" />
        </svg>
      </div>
      <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center gap-4 text-center">
        <span className="font-body text-label uppercase text-primary-fixed-dim">{sanctuary.eyebrow}</span>
        <h2 className="font-display text-headline-lg tracking-tight">{sanctuary.title}</h2>
        <p className="max-w-xl font-body text-body-lg text-primary-fixed-dim">{sanctuary.body}</p>
        <NewsletterForm variant="banner" submitLabel="Subscribe" />
        <p className="mt-2 font-body text-label-sm text-primary-fixed-dim/70">{sanctuary.note}</p>
      </div>
    </section>
  );
}
