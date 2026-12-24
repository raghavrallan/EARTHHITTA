import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";

interface IngredientsHeroProps {
  kicker: string;
  title: string;
  subtitle?: string;
  body: string;
  imageUrl?: string | null;
  imageAlt?: string;
}

const STATS = [
  { value: "100%", label: "Whole Plant" },
  { value: "6 Ritus", label: "Solar Cycles" },
  { value: "Zero", label: "Isolates" },
  { value: "Single", label: "Origin" },
] as const;

/** Specimen flatlay from Stitch Ingredients screen when editorial image is unset. */
const SPECIMEN_IMAGE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuCcnwrUbXRT3xZlI5KkoErltGN2UDBF2kumFa-cBMa6DUzfXDJhG6S685q12usMjF2_7Bie4KTqjPV49kV2_3BxyQUegMX6tpB0nNqBvx16rb8uxtPUF-X7OPxP4JVrK7s-6UmQYGMbbgFgBTKNWWgZatEGH7-lhNoBGfIzI0PBC1q4SsETlXML9N_ggdKB2wwqhmmrLhAQrvpYuuPALaq7E3hmvWt5SCBINeBDh-9Q";

export function IngredientsHero({
  kicker,
  title,
  subtitle,
  body,
  imageUrl,
  imageAlt = "",
}: IngredientsHeroProps) {
  const paragraphs = body.split(/\n\n+/).filter((paragraph) => paragraph.trim().length > 0);
  const specimenSrc = imageUrl || SPECIMEN_IMAGE;
  const specimenAlt =
    imageUrl && imageAlt
      ? imageAlt
      : "Artisanal specimen flatlay of Kashmiri saffron, sandalwood shavings, vetiver root bundles, and fresh sacred basil on handmade cotton paper";

  return (
    <section className="w-full px-5 py-space-xl md:px-10 lg:px-16">
      <div className="mx-auto flex max-w-7xl flex-col gap-10">
        <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <p className="font-body text-label uppercase tracking-widest text-secondary">{kicker}</p>
            <h1 className="mt-3 font-display text-display tracking-tight text-primary">{title}</h1>
            {subtitle ? (
              <p className="mt-3 font-body text-body-lg text-on-surface-variant">{subtitle}</p>
            ) : null}
            <div className="mt-4 flex flex-col gap-3">
              {paragraphs.map((paragraph) => (
                <p
                  key={paragraph.slice(0, 48)}
                  className="font-body text-body-lg leading-relaxed text-on-surface-variant"
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 rounded-xl bg-surface-low p-4 sm:gap-4 sm:p-5">
            {STATS.map((stat, index) => (
              <div key={stat.label} className="flex items-center gap-2 sm:gap-4">
                {index > 0 ? <div className="h-10 w-px bg-outline-variant/40" aria-hidden="true" /> : null}
                <div className="px-1 text-center sm:px-3">
                  <span className="block font-display text-headline-sm text-primary">{stat.value}</span>
                  <span className="font-body text-label-sm uppercase tracking-wider text-on-surface-variant">
                    {stat.label}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative w-full overflow-hidden rounded-xl bg-surface-container shadow-sm">
          <div className="relative h-[280px] w-full sm:h-[400px] lg:h-[520px]">
            <Photo
              src={specimenSrc}
              alt={specimenAlt}
              sizes={IMAGE_SIZES.ingredientsHero}
              className="object-cover object-center transition-transform duration-700 hover:scale-[1.01]"
              preload
            />
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-primary/70 via-transparent to-transparent"
              aria-hidden="true"
            />
            <div className="absolute inset-x-0 bottom-0 flex flex-col items-start justify-between gap-4 p-5 text-on-primary sm:flex-row sm:items-end sm:p-6">
              <div className="max-w-xl">
                <span className="mb-1 block font-body text-label-sm uppercase tracking-widest text-primary-fixed">
                  Materia Medica Specimen Table No. 04
                </span>
                <p className="font-display text-headline-sm leading-snug">
                  Authentic botanical specimens awaiting cold oil maceration and brass alembic steam
                  extraction.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-[0.125rem] bg-surface/80 px-4 py-2 font-body text-label-sm uppercase tracking-wider text-primary backdrop-blur-md">
                <span className="material-symbols-outlined text-[18px] text-secondary" aria-hidden="true">
                  eco
                </span>
                Single-Origin Sourced
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
