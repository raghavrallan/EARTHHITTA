import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import type { HomeContent } from "@/lib/types";

interface PhilosophyProps {
  philosophy: HomeContent["philosophy"];
}

export function Philosophy({ philosophy }: PhilosophyProps) {
  return (
    <section id="brand-philosophy" className="bg-surface-container px-5 py-space-xl md:px-10 lg:px-16">
      <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-7">
          <span className="font-body text-label uppercase text-tertiary-container">
            {philosophy.eyebrow}
          </span>
          <h2 className="font-display text-headline-lg leading-snug tracking-tight text-primary">
            {philosophy.title}
            <br />
            <span className="font-normal italic">{philosophy.titleAccent}</span>
          </h2>
          <p className="font-body text-body-lg leading-relaxed text-on-surface-variant">
            {philosophy.body}
          </p>
          <blockquote className="relative mt-2 overflow-hidden rounded-xl bg-surface-low p-6 shadow-sm">
            <span className="pointer-events-none absolute -top-4 right-4 font-display text-display text-primary/10">
              “
            </span>
            <p className="font-display text-headline-sm leading-relaxed text-primary italic">
              {philosophy.quote}
            </p>
            <footer className="mt-4 flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-container font-display text-xs text-on-primary">
                A
              </div>
              <div>
                <p className="font-body text-label tracking-wide text-primary">{philosophy.founder}</p>
                <p className="font-body text-label-sm text-on-surface-variant">{philosophy.role}</p>
              </div>
            </footer>
          </blockquote>
        </div>
        <div className="relative lg:col-span-5">
          <div className="overflow-hidden rounded-2xl bg-surface-high p-3 shadow-xl">
            <div className="relative h-[420px] overflow-hidden rounded-xl">
              <Photo
                src={philosophy.image}
                alt={philosophy.imageAlt}
                sizes={IMAGE_SIZES.mediaForty}
              />
            </div>
          </div>
          <div className="relative z-10 -mt-8 ml-6 inline-block rounded-lg bg-primary px-6 py-4 text-on-primary shadow-lg">
            <p className="font-display text-headline-md tracking-tight">{philosophy.stat}</p>
            <p className="font-body text-label-sm uppercase text-primary-fixed-dim">
              {philosophy.statLabel}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
