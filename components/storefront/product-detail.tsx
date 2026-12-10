import Link from "next/link";
import { AddButton } from "@/components/storefront/add-button";
import { Icon } from "@/components/storefront/icon";
import { Photo } from "@/components/storefront/photo";
import { ReviewForm } from "@/components/storefront/review-form";
import { formatMoney } from "@/lib/money";
import type { FormulationNotes } from "@/lib/queries/product-page";
import type { Product } from "@/lib/types";

export interface ProductReview {
  id: string;
  reviewer: string;
  rating: number;
  location: string;
  body: string;
}

interface Formulation extends Product {
  description: string;
  collectionSlug: string;
  collectionName: string;
}

interface ProductDetailProps {
  product: Formulation;
  reviews: ProductReview[];
  companions: Product[];
  notes: FormulationNotes;
  canReview: boolean;
  signedIn: boolean;
}

const band = "px-5 md:px-10 lg:px-16";
const wrap = "mx-auto w-full max-w-7xl";
const sectionPad = "py-12";

const badgeClass: Record<Product["badgeTone"], string> = {
  primary: "bg-primary text-on-primary",
  secondary: "bg-secondary text-on-secondary",
  tertiary: "bg-tertiary-container text-on-tertiary-container",
};

const trustBadges = [
  { icon: "science", label: "Hand-poured in 40-bottle batches" },
  { icon: "clean_hands", label: "Zero synthetic additives" },
  { icon: "recycling", label: "100% recyclable amber glass" },
] as const;

const snehapakaPhases = [
  {
    phase: "Phase 01",
    days: "Days 1–3",
    title: "The Kashaya Decoction",
    body: "Twenty-six wild-harvested roots and barks are gently simmered in hand-hammered pure copper cauldrons over controlled brass embers, slowly reducing until only one-fourth of the concentrated herbal liquor remains.",
    mechanism: "Extracts high-molecular-weight water-soluble tannins",
  },
  {
    phase: "Phase 02",
    days: "Days 4–10",
    title: "The Sacred Milk Binding",
    body: "Fresh mountain goat's milk and pink lotus blossom petals are introduced to the herbal decoction. The milk's delicate natural lactic lipids encapsulate the plant actives, preventing oxidation and mimicking human skin lipids.",
    mechanism: "Liposomal nutrient delivery matrix synthesis",
  },
  {
    phase: "Phase 03",
    days: "Days 11–18",
    title: "Solar Cold Maceration",
    body: "Finest Kashmiri Mongra saffron stigmas are pulverized in granite mortars with cold-pressed black sesame oil. The vessel is exposed to tempered morning sunlight to dissolve the deep red crocin without degrading thermal actives.",
    mechanism: "Preserves unstable crocin carotenoids & safranal",
  },
  {
    phase: "Phase 04",
    days: "Days 19–21",
    title: "Lunar Curing & Bottling",
    body: "The elixir settles in unglazed terracotta vessels through the waxing moon to harmonize bio-energy. It is quadruple-filtered through unbleached natural khadi linen directly into biophotonic violet-amber apothecary vessels.",
    mechanism: "Zero micro-plastics, preserves bio-photons for 24 months",
  },
] as const;

function instructions(summary: string, description: string): string | null {
  const lead = summary.trim();
  const full = description.trim();
  if (!full || full === lead) {
    return null;
  }
  if (lead && full.startsWith(lead)) {
    const rest = full.slice(lead.length).trim();
    return rest.length > 0 ? rest : null;
  }
  return full;
}

function Stars({ rating }: { rating: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="inline-flex text-tertiary-container" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <Icon key={index} name="star" filled={index < filled} className="text-[18px]" />
      ))}
    </span>
  );
}

function ratingLine(product: Formulation): string {
  if (product.reviewCount === 0 || product.rating == null) {
    return "No reviews yet.";
  }
  const noun = product.reviewCount === 1 ? "review" : "reviews";
  return `${product.rating.toFixed(1)} from ${product.reviewCount} ${noun}.`;
}

function ratingDistribution(reviews: ProductReview[]): { star: number; count: number; percent: number }[] {
  const counts = [0, 0, 0, 0, 0];
  for (const review of reviews) {
    const star = Math.max(1, Math.min(5, Math.round(review.rating)));
    counts[star - 1] += 1;
  }
  const total = reviews.length;
  return [5, 4, 3, 2, 1].map((star) => {
    const count = counts[star - 1] ?? 0;
    return {
      star,
      count,
      percent: total === 0 ? 0 : Math.round((count / total) * 100),
    };
  });
}

export function ProductDetail({
  product,
  reviews,
  companions,
  notes,
  canReview,
  signedIn,
}: ProductDetailProps) {
  const howTo = instructions(product.summary, product.description);
  const quote = notes.quote;
  const botanicalCols =
    notes.botanicals.length >= 4
      ? "sm:grid-cols-2 lg:grid-cols-4"
      : notes.botanicals.length === 3
        ? "sm:grid-cols-2 lg:grid-cols-3"
        : notes.botanicals.length === 2
          ? "sm:grid-cols-2"
          : "";
  const distribution = ratingDistribution(reviews);

  return (
    <div className="flex flex-col">
      <section className={`bg-surface-low ${band} py-4 max-md:pt-16`}>
        <div className={`${wrap} flex flex-col gap-3 md:flex-row md:items-center md:justify-between`}>
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 font-body text-label-sm uppercase text-on-surface-variant">
            <Link href="/" className="hover:text-primary">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/shop" className="hover:text-primary">
              Shop
            </Link>
            <span aria-hidden="true">/</span>
            <Link href={`/shop/${product.collectionSlug}`} className="hover:text-primary">
              {product.collectionName}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-primary">{product.name}</span>
          </nav>
          <p className="flex flex-wrap items-center gap-2 font-body text-label-sm text-on-surface">
            {product.badge ? <span className="rounded-full bg-surface-container px-3 py-1">{product.badge}</span> : null}
            <span className="text-on-surface-variant">{product.stock} left in this batch.</span>
          </p>
        </div>
      </section>

      <section className={`${band} py-6 lg:py-8`}>
        <div className={`${wrap} grid items-start gap-8 lg:grid-cols-12 lg:gap-10`}>
          <div className="flex flex-col gap-4 lg:col-span-7">
            <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-surface-container shadow-sm">
              <Photo src={product.image} alt={product.imageAlt} priority sizes="(min-width: 1024px) 58vw, 100vw" />
              {product.badge ? (
                <span
                  className={`absolute top-5 left-5 rounded-full px-3 py-1 font-body text-label-sm uppercase ${badgeClass[product.badgeTone]}`}
                >
                  {product.badge}
                </span>
              ) : null}
            </div>
            <div className="flex flex-col gap-3 rounded-xl bg-surface-high p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-body text-label uppercase text-primary">{product.latin}</p>
                <p className="mt-1 font-body text-body text-on-surface-variant">{product.collectionName}</p>
              </div>
              <Link href="/ingredients" className="font-body text-label uppercase text-tertiary hover:underline">
                Ingredients
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-5 lg:sticky lg:top-28 lg:col-span-5">
            <div className="flex flex-col gap-2">
              <p className="font-body text-label uppercase text-tertiary">{product.latin}</p>
              <h1 className="font-display text-headline-lg tracking-tight text-primary">{product.name}</h1>
              <p className="font-body text-body-lg text-on-surface-variant">{product.summary}</p>
            </div>

            <p className="flex flex-wrap items-center gap-2 font-body text-body text-on-surface">
              {product.reviewCount > 0 && product.rating != null ? <Stars rating={product.rating} /> : null}
              <a href="#reviews" className="underline decoration-outline-variant underline-offset-4 hover:text-primary">
                {ratingLine(product)}
              </a>
            </p>

            <div className="rounded-xl bg-surface-container p-5">
              <p className="font-display text-headline-lg tabular-nums text-primary">{formatMoney(product.priceCents)}</p>
              <p className="mt-1 font-body text-body text-on-surface-variant">{product.latin}</p>
            </div>

            <AddButton productId={product.id} stock={product.stock} showQuantity />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {trustBadges.map((badge) => (
                <div key={badge.label} className="flex items-center gap-2.5 rounded-lg bg-surface-low p-3">
                  <Icon name={badge.icon} className="shrink-0 text-[20px] text-secondary" />
                  <span className="font-body text-label-sm leading-tight text-on-surface-variant">{badge.label}</span>
                </div>
              ))}
            </div>

            {howTo ? (
              <div className="rounded-xl bg-surface-container p-5">
                <h2 className="font-body text-label uppercase text-primary">How to use it</h2>
                <p className="mt-2 font-body text-body leading-relaxed text-on-surface">{howTo}</p>
              </div>
            ) : null}

            <div className="flex flex-col gap-2">
              <details className="group rounded-xl bg-surface-container open:shadow-sm">
                <summary className="flex list-none items-center justify-between gap-3 p-4 font-body text-title text-primary [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2">
                    <span className="font-display text-headline-sm text-tertiary" aria-hidden="true">
                      ✦
                    </span>
                    The Scent & Sensory Texture Profile
                  </span>
                  <Icon name="expand_more" className="shrink-0 text-primary transition-transform duration-300 group-open:rotate-180" />
                </summary>
                <div className="space-y-3 px-5 pb-5 font-body text-body text-on-surface-variant">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg bg-surface-high/60 p-3">
                      <p className="font-body text-label-sm uppercase tracking-wider text-primary">Top Aromatics</p>
                      <p className="mt-0.5 font-body text-label-sm">
                        Golden Kashmiri saffron, warm amber, crushed honeyed lotus stamens.
                      </p>
                    </div>
                    <div className="rounded-lg bg-surface-high/60 p-3">
                      <p className="font-body text-label-sm uppercase tracking-wider text-primary">Base Essence</p>
                      <p className="mt-0.5 font-body text-label-sm">
                        Creamy Mysore sandalwood, wild vetiver root, toasted black sesame seed.
                      </p>
                    </div>
                  </div>
                  <p>
                    <span className="font-semibold text-primary">Sensory Texture:</span> A silky, fast-sinking
                    micro-lipid oil with a rich golden hue that melts immediately on warm skin without leaving greasy
                    residue. Leaves an instant velvet veil and subtle radiant sheen.
                  </p>
                </div>
              </details>

              <details className="group rounded-xl bg-surface-container open:shadow-sm">
                <summary className="flex list-none items-center justify-between gap-3 p-4 font-body text-title text-primary [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2">
                    <span className="font-display text-headline-sm text-tertiary" aria-hidden="true">
                      ✦
                    </span>
                    Dosha Harmony & Skin Resonance
                  </span>
                  <Icon name="expand_more" className="shrink-0 text-primary transition-transform duration-300 group-open:rotate-180" />
                </summary>
                <div className="space-y-3 px-5 pb-5 font-body text-body text-on-surface-variant">
                  <p>
                    Formulated to be universally <span className="font-semibold text-primary">Tri-Doshic</span>{" "}
                    (suitable for Vata, Pitta, and Kapha complexions) with heightened therapeutic benefit for:
                  </p>
                  <ul className="list-disc space-y-2 pl-5">
                    <li>
                      <span className="font-semibold text-primary">Pitta (Heat & Inflammation):</span> Cools
                      reactive redness and blemish flare-ups through cooling Indian Madder and Sandalwood.
                    </li>
                    <li>
                      <span className="font-semibold text-primary">Vata (Dryness & Depletion):</span> Nourishes
                      dehydrated moisture barriers with essential fatty acids from fresh goat&apos;s milk and
                      cold-pressed sesame lipid matrices.
                    </li>
                    <li>
                      <span className="font-semibold text-primary">Kapha (Sluggish Tone):</span> Saffron&apos;s natural
                      bio-active crocin stimulates micro-circulation, dislodging stubborn hyperpigmentation.
                    </li>
                  </ul>
                </div>
              </details>

              <details className="group rounded-xl bg-surface-container open:shadow-sm">
                <summary className="flex list-none items-center justify-between gap-3 p-4 font-body text-title text-primary [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2">
                    <span className="font-display text-headline-sm text-tertiary" aria-hidden="true">
                      ✦
                    </span>
                    Full Ayurvedic 26-Botanical Composition
                  </span>
                  <Icon name="expand_more" className="shrink-0 text-primary transition-transform duration-300 group-open:rotate-180" />
                </summary>
                <div className="space-y-3 px-5 pb-5 font-body text-body text-on-surface-variant">
                  <p className="leading-relaxed">
                    <span className="font-semibold text-primary">Classical Astanga Hridaya Formula:</span>
                    <br />
                    Crocus sativus (Mongra Saffron / Kumkuma Stigma), Santalum album (Mysore Sandalwood / Chandana),
                    Pterocarpus santalinus (Red Sandalwood / Raktachandana), Rubia cordifolia (Indian Madder / Manjistha
                    Root), Glycyrrhiza glabra (Licorice Root / Yashtimadhu), Nelumbo nucifera (Sacred Indian Lotus / Padma
                    Pollen), Ficus benghalensis (Banyan Leaf Buds / Nyagrodha), Vetiveria zizanioides (Vetiver / Ushira
                    Root), Prunus cerasoides (Himalayan Cherry / Padmaka), Laccifer lacca (Purified Shellac Resin /
                    Laksha), Caprae Lac (Fresh Pure Mountain Goat Milk), Sesamum indicum (Cold-pressed Black Sesame Seed
                    Oil / Tila Taila).
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="rounded bg-secondary-container px-2.5 py-1 font-body text-label-sm text-primary">
                      100% Wildcrafted & Organic
                    </span>
                    <span className="rounded bg-secondary-container px-2.5 py-1 font-body text-label-sm text-primary">
                      Zero Synthetics / Preservatives
                    </span>
                  </div>
                </div>
              </details>
            </div>
          </div>
        </div>
      </section>

      <section className={`bg-surface-low ${band} ${sectionPad}`}>
        <div className={`${wrap} flex flex-col gap-8`}>
          <div className="grid items-end gap-6 lg:grid-cols-12">
            <div className={quote ? "lg:col-span-7" : "lg:col-span-8"}>
              <p className="font-body text-label uppercase text-tertiary">Sacred Pharmacopoeia</p>
              <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">
                The 21-Day Sacred Snehapaka Method
              </h2>
              <p className="mt-2 font-body text-body-lg text-on-surface-variant">
                Why our Kumkumadi takes three full weeks to mature, while commercial factory serums are synthesized in
                thirty minutes.
              </p>
            </div>
            <div className={`flex items-center gap-4 rounded-xl bg-surface-container p-4 ${quote ? "lg:col-span-5" : "lg:col-span-4"}`}>
              <Icon name="schedule" className="shrink-0 text-[28px] text-tertiary-container" />
              <div>
                <p className="font-body text-label-sm uppercase tracking-widest text-primary">504 Continuous Hours</p>
                <p className="font-body text-label-sm text-on-surface-variant">Triple-phase thermo-botanical extraction</p>
              </div>
            </div>
          </div>

          {quote ? (
            <blockquote className="rounded-xl bg-surface p-6 shadow-sm">
              <p className="font-display text-headline-sm leading-relaxed text-primary">{quote.text}</p>
              <footer className="mt-4">
                <p className="font-body text-label text-primary">{quote.name}</p>
                {quote.role ? <p className="font-body text-label-sm text-on-surface-variant">{quote.role}</p> : null}
              </footer>
            </blockquote>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {snehapakaPhases.map((step) => (
              <article key={step.phase} className="flex flex-col justify-between gap-4 rounded-xl bg-surface p-5 shadow-sm">
                <div>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <span className="font-body text-label-sm uppercase tracking-widest text-tertiary">{step.phase}</span>
                    <span className="rounded-full bg-secondary-container px-2.5 py-0.5 font-body text-label-sm font-semibold text-primary">
                      {step.days}
                    </span>
                  </div>
                  <h3 className="font-display text-headline-sm text-primary">{step.title}</h3>
                  <p className="mt-2 font-body text-body text-on-surface-variant">{step.body}</p>
                </div>
                <div className="rounded-lg bg-surface-container/40 p-3">
                  <span className="block font-body text-[10px] uppercase tracking-wider text-secondary">Key Mechanism</span>
                  <span className="font-body text-label-sm text-on-surface-variant">{step.mechanism}</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {notes.botanicals.length > 0 ? (
        <section className={`${band} ${sectionPad}`}>
          <div className={`${wrap} flex flex-col gap-6`}>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <p className="font-body text-label uppercase text-tertiary">Wildcrafted Alchemy</p>
                <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">Four Pillar Botanicals</h2>
                <p className="mt-2 font-body text-body-lg text-on-surface-variant">
                  Uncompromised purity. Harvested by hand during precise biodynamic lunar alignments.
                </p>
              </div>
              <Link href="/ingredients" className="font-body text-label uppercase text-primary hover:underline">
                All botanicals
              </Link>
            </div>
            <div className={`grid gap-4 ${botanicalCols}`}>
              {notes.botanicals.map((item) => (
                <article
                  key={item.name}
                  className={`gap-4 rounded-xl bg-surface-low p-5 ${
                    notes.botanicals.length === 1 ? "flex max-w-3xl items-start" : "flex flex-col"
                  }`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary-container text-primary">
                    <Icon name={item.icon} className="text-[18px]" />
                  </div>
                  <div>
                    <p className="font-body text-label-sm uppercase text-tertiary">{item.origin}</p>
                    <h3 className="mt-1 font-display text-headline-sm text-primary">{item.name}</h3>
                    <p className="font-body text-label-sm text-on-surface-variant">{item.latin}</p>
                  </div>
                  <p className="font-body text-body text-on-surface-variant">{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {companions.length > 0 ? (
        <section className={`bg-surface-container ${band} ${sectionPad}`}>
          <div className={`${wrap} flex flex-col gap-6`}>
            <div>
              <p className="font-body text-label uppercase text-tertiary">Layered Synergy</p>
              <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">Designed to Pair in Synergy</h2>
              <p className="mt-1 font-body text-body-lg text-on-surface-variant">
                Enhance clinical absorption and energetic resonance by layering complimentary botanical formulations.
              </p>
            </div>
            <div
              className={`grid gap-6 ${
                companions.length >= 3 ? "sm:grid-cols-2 lg:grid-cols-3" : companions.length === 2 ? "sm:grid-cols-2" : "max-w-md"
              }`}
            >
              {companions.map((item) => (
                <article key={item.id} className="flex flex-col overflow-hidden rounded-xl bg-surface shadow-sm">
                  <Link href={`/products/${item.slug}`} className="relative block h-64 overflow-hidden bg-surface-high">
                    <Photo src={item.image} alt={item.imageAlt} sizes="(min-width: 1024px) 30vw, 100vw" />
                    {item.badge ? (
                      <span className={`absolute top-3 left-3 rounded px-2.5 py-1 font-body text-label-sm ${badgeClass[item.badgeTone]}`}>
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                  <div className="flex flex-1 flex-col gap-3 p-5">
                    <div>
                      <p className="font-body text-label-sm uppercase text-secondary">{item.latin}</p>
                      <h3 className="mt-1 font-display text-headline-sm text-primary">
                        <Link href={`/products/${item.slug}`} className="hover:text-tertiary">
                          {item.name}
                        </Link>
                      </h3>
                      <p className="mt-2 font-body text-body text-on-surface-variant">{item.summary}</p>
                    </div>
                    <p className="font-body text-title tabular-nums text-primary">{formatMoney(item.priceCents)}</p>
                    <AddButton productId={item.id} stock={item.stock} />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section id="reviews" style={{ scrollMarginTop: "12rem" }} className={`bg-surface-low ${band} ${sectionPad}`}>
        <div className={`${wrap} flex flex-col gap-6`}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="font-display text-headline-lg text-primary">Reviews</h2>
            {canReview ? (
              <a
                href="#write-review"
                className="inline-flex items-center justify-center rounded-xl bg-surface-container px-6 py-3.5 font-body text-label uppercase tracking-wider text-primary transition-colors hover:bg-surface-high"
              >
                Write a Reflection
              </a>
            ) : null}
          </div>

          <div className="flex flex-col gap-6 rounded-2xl bg-surface p-6 shadow-sm lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:p-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="text-center sm:min-w-[7rem]">
                {product.reviewCount > 0 && product.rating != null ? (
                  <>
                    <p className="font-display text-display leading-none text-primary">{product.rating.toFixed(1)}</p>
                    <div className="mt-1 flex justify-center">
                      <Stars rating={product.rating} />
                    </div>
                    <p className="mt-1 font-body text-label-sm text-on-surface-variant">
                      {product.reviewCount} {product.reviewCount === 1 ? "Review" : "Reviews"}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-display text-display leading-none text-primary">—</p>
                    <p className="mt-2 font-body text-label-sm text-on-surface-variant">No reviews yet</p>
                  </>
                )}
              </div>

              {reviews.length > 0 ? (
                <>
                  <div className="hidden h-14 w-px bg-primary/10 sm:block" aria-hidden="true" />
                  <div className="grid w-full max-w-md grid-cols-1 gap-3" aria-label="Rating distribution from published reviews">
                    {distribution.map((row) => (
                      <div key={row.star} className="grid grid-cols-[3rem_1fr_2.5rem] items-center gap-2">
                        <span className="font-body text-label-sm text-primary">{row.star} star</span>
                        <div className="h-1.5 overflow-hidden rounded-full bg-surface-container">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${row.percent}%` }} />
                        </div>
                        <span className="text-right font-body text-[11px] tabular-nums text-on-surface-variant">
                          {row.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}
            </div>

            <p className="font-body text-body text-on-surface-variant lg:max-w-xs">
              {product.reviewCount > 0 && product.rating != null
                ? ratingLine(product)
                : "Verified ritualist reflections appear here after a purchase."}
            </p>
          </div>

          {reviews.length === 0 ? (
            <p className="font-body text-body text-on-surface-variant">No one has reviewed this formulation yet.</p>
          ) : (
            <ul className={`grid gap-4 ${reviews.length >= 3 ? "md:grid-cols-3" : reviews.length === 2 ? "md:grid-cols-2" : ""}`}>
              {reviews.map((review) => (
                <li key={review.id} className="flex flex-col gap-3 rounded-xl bg-surface p-5 shadow-sm">
                  <p className="flex flex-wrap items-center justify-between gap-2">
                    <Stars rating={review.rating} />
                    <span className="font-body text-label-sm text-secondary">{review.rating} / 5</span>
                  </p>
                  <p className="font-body text-body leading-relaxed text-on-surface">{review.body}</p>
                  <p className="mt-auto font-body text-label text-primary">
                    {review.reviewer || "Ritualist"}
                    {review.location ? <span className="font-normal text-on-surface-variant"> · {review.location}</span> : null}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {canReview ? (
            <div id="write-review">
              <ReviewForm productId={product.id} />
            </div>
          ) : null}
          {signedIn && !canReview ? (
            <p className="font-body text-body text-on-surface-variant">
              A review opens after you order this formulation, and only once.
            </p>
          ) : null}
          {!signedIn ? (
            <p className="font-body text-body text-on-surface-variant">
              <Link href={`/login?next=/products/${product.slug}`} className="text-primary">
                Sign in
              </Link>{" "}
              to review a formulation you have ordered.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
