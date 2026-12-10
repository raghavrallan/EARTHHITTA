import Link from "next/link";

export function IngredientsCta() {
  return (
    <section className="w-full px-5 py-12 text-center md:px-10 lg:px-16">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-4">
        <p className="font-body text-label uppercase tracking-wider text-secondary">
          Lunar Apothecary Dispensing
        </p>
        <h2 className="font-display text-headline-lg tracking-tight text-primary">
          Experience These Living Ingredients in Our Limited Batches.
        </h2>
        <p className="font-body text-body-lg text-on-surface-variant">
          Due to strictly non-mechanized foraging cycles, each small-batch formulation is hand-blended
          in numbered series until the following solar harvest.
        </p>
        <div className="mt-2 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row">
          <Link
            href="/shop"
            className="inline-flex items-center justify-center rounded-[0.125rem] bg-primary px-6 py-3 font-body text-label uppercase tracking-wider text-on-primary transition-colors hover:bg-primary-container"
          >
            Shop Formulations by Botanical
          </Link>
          <Link
            href="/pages/faq"
            className="inline-flex items-center justify-center rounded-[0.125rem] bg-surface-container px-6 py-3 font-body text-label uppercase tracking-wider text-primary transition-colors hover:bg-surface-high"
          >
            Schedule Herbalist Consultation
          </Link>
        </div>
      </div>
    </section>
  );
}
