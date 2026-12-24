import Link from "next/link";
import { Icon } from "@/components/storefront/icon";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";
import type { HomeContent } from "@/lib/types";

interface CollectionsProps {
  collections: HomeContent["collections"];
}

export function Collections({ collections }: CollectionsProps) {
  return (
    <section className="bg-surface px-5 py-space-xl md:px-10 lg:px-16">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="font-body text-label uppercase text-secondary">{collections.eyebrow}</span>
            <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">
              {collections.title}
            </h2>
          </div>
          <p className="max-w-md font-body text-body text-on-surface-variant">{collections.intro}</p>
        </div>
        <div className="grid gap-8 md:grid-cols-3">
          {collections.items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group flex flex-col overflow-hidden rounded-2xl bg-surface-low shadow-sm transition duration-500 hover:shadow-xl"
            >
              <div className="relative h-80 overflow-hidden bg-surface-container">
                <Photo
                  src={item.image}
                  alt={item.imageAlt}
                  className="object-cover transition duration-700 group-hover:scale-105"
                  sizes={IMAGE_SIZES.collectionStrip}
                />
                <span className="absolute top-4 left-4 rounded bg-surface/90 px-3 py-1 font-body text-label-sm uppercase tracking-wider text-primary backdrop-blur-md">
                  {item.eyebrow}
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-4 p-6">
                <div>
                  <h3 className="font-display text-headline-md text-primary transition-colors group-hover:text-tertiary-container">
                    {item.title}
                  </h3>
                  <p className="mt-2 font-body text-body text-on-surface-variant">{item.description}</p>
                </div>
                <div className="flex items-center justify-between pt-4 font-body text-label uppercase tracking-wider text-primary transition-transform group-hover:translate-x-1">
                  <span>{item.cta}</span>
                  <Icon name="arrow_right_alt" className="text-[18px]" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
