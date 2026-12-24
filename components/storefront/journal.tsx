import Link from "next/link";
import { Icon } from "@/components/storefront/icon";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import type { HomeContent } from "@/lib/types";

interface JournalProps {
  journal: HomeContent["journal"];
}

export function Journal({ journal }: JournalProps) {
  return (
    <section id="journal" className="bg-surface px-5 py-space-xl md:px-10 lg:px-16">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="font-body text-label uppercase text-secondary">{journal.eyebrow}</span>
            <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">
              {journal.title}
            </h2>
          </div>
          <Link
            href="/journal"
            className="flex items-center gap-1 font-body text-label uppercase tracking-wider text-primary hover:text-tertiary-container"
          >
            <span>Read All Essays</span>
            <Icon name="arrow_forward" className="text-[16px]" />
          </Link>
        </div>
        <div className="grid gap-8 md:grid-cols-3">
          {journal.items.map((entry) => (
            <Link key={entry.slug} href={`/journal/${entry.slug}`} className="group flex flex-col gap-3">
              <div className="relative h-64 overflow-hidden rounded-xl bg-surface-container">
                <Photo
                  src={entry.image}
                  alt={entry.imageAlt}
                  className="object-cover transition duration-500 group-hover:scale-105"
                  sizes={IMAGE_SIZES.collectionStrip}
                />
                <span className="absolute bottom-3 left-3 rounded bg-surface/90 px-2.5 py-1 font-body text-label-sm text-primary backdrop-blur-md">
                  {entry.readTime}
                </span>
              </div>
              <div>
                <span className="font-body text-label-sm uppercase text-tertiary-container">
                  {entry.category}
                </span>
                <h3 className="mt-1 font-display text-headline-sm text-primary transition-colors group-hover:text-tertiary-container">
                  {entry.title}
                </h3>
                <p className="mt-1 line-clamp-2 font-body text-xs text-on-surface-variant">
                  {entry.excerpt}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
