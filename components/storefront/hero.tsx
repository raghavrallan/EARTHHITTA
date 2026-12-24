import Link from "next/link";
import { Icon } from "@/components/storefront/icon";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import type { HomeContent } from "@/lib/types";

interface HeroProps {
  hero: HomeContent["hero"];
}

export function Hero({ hero }: HeroProps) {
  return (
    <section className="relative flex min-h-[720px] items-center overflow-hidden bg-surface-low lg:min-h-[942px]">
      <div className="absolute inset-0">
        <Photo
          src={hero.image}
          alt={hero.imageAlt}
          preload
          sizes={IMAGE_SIZES.heroFullBleed}
          className="scale-105 object-cover brightness-[0.92] saturate-[0.88]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-surface/95 via-surface/75 to-transparent lg:w-3/4" />
        <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent" />
      </div>
      <div className="relative z-10 w-full px-5 py-16 md:px-10 lg:px-16">
        <div className="max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-surface-container/90 px-3 py-1.5 shadow-sm backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-secondary" />
            <span className="font-body text-label-sm uppercase text-primary">{hero.provenance}</span>
            <span className="text-outline-variant">•</span>
            <span className="font-body text-label-sm font-semibold uppercase text-secondary">
              {hero.homegrown}
            </span>
          </div>
          <h1 className="mb-4 font-display text-[2.4rem] leading-[1.08] tracking-tight text-primary sm:text-display">
            {hero.title}
            <br />
            <span className="font-display text-[1.75rem] font-normal italic text-primary-container sm:text-headline-lg">
              {hero.titleAccent}
            </span>
          </h1>
          <p className="mb-7 max-w-xl font-body text-body-lg leading-relaxed text-on-surface-variant">
            {hero.lede}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/shop"
              className="inline-flex items-center justify-center rounded-[0.125rem] bg-primary-container px-8 py-3.5 font-body text-label uppercase tracking-wider text-on-primary shadow-md transition hover:bg-primary hover:shadow-lg"
            >
              {hero.primaryCta}
            </Link>
            <Link
              href="/story"
              className="group inline-flex items-center gap-2 px-4 py-3 font-body text-label uppercase tracking-wider text-tertiary-container hover:text-primary"
            >
              <span>{hero.secondaryCta}</span>
              <Icon
                name="arrow_forward"
                className="text-[16px] transition-transform duration-300 group-hover:translate-x-1"
              />
            </Link>
          </div>
          <div className="mt-12 flex flex-wrap items-center gap-6 border-t border-primary/10 pt-4 font-body text-label-sm uppercase text-on-surface-variant">
            {hero.notes.map((note) => (
              <div
                key={note.label}
                className={`items-center gap-2 ${note.hideOnSmall ? "hidden sm:flex" : "flex"}`}
              >
                <Icon name={note.icon} className="text-[18px] text-secondary" />
                <span>{note.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="absolute right-8 bottom-8 hidden max-w-xs items-center gap-3.5 rounded-lg bg-surface-high/90 px-4 py-3 shadow-lg backdrop-blur-md md:flex lg:right-16">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-primary">
          <Icon name="spa" className="text-[20px]" />
        </div>
        <div>
          <p className="font-body text-label-sm font-semibold uppercase tracking-wider text-primary">
            {hero.badgeTitle}
          </p>
          <p className="font-body text-xs text-on-surface-variant">{hero.badgeBody}</p>
        </div>
      </div>
    </section>
  );
}
