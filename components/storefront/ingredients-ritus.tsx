import { INGREDIENTS_RITUS } from "@/lib/ingredients";

export function IngredientsRitus() {

  return (
    <section className="w-full bg-surface-low px-5 py-space-xl md:px-10 lg:px-16">
      <div className="mx-auto flex max-w-7xl flex-col gap-10">
        <div className="max-w-3xl">
          <p className="font-body text-label uppercase tracking-wider text-secondary">
            Cosmic Rhythm Alignment
          </p>
          <h2 className="mt-2 font-display text-headline-lg tracking-tight text-primary">
            The Six Ritus: Lunar Foraging Matrix
          </h2>
          <p className="mt-3 font-body text-body-lg text-on-surface-variant">
            In traditional Ayurvedic pharmacognosy, a botanical’s biochemical potency changes as the
            earth tilts toward the sun. We harvest exclusively according to the six Ritus to capture
            botanicals at maximum prana.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {INGREDIENTS_RITUS.map((ritu) => (
            <article
              key={ritu.season}
              className="flex flex-col gap-3 rounded-xl bg-surface p-6 shadow-sm transition-shadow hover:shadow-md"
            >
              <div>
                <p className="font-body text-label-sm uppercase tracking-wider text-tertiary">
                  {ritu.season}
                </p>
                <p className="mt-1 font-body text-label-sm text-on-surface-variant">{ritu.months}</p>
              </div>
              <h3 className="font-display text-headline-sm text-primary">{ritu.title}</h3>
              <p className="font-body text-body text-on-surface-variant">{ritu.body}</p>
              <div className="mt-auto border-t border-outline-variant/40 pt-3">
                <span className="block font-body text-label-sm uppercase tracking-wider text-outline">
                  {ritu.metaLabel}
                </span>
                <span className="font-body text-body font-semibold text-primary">{ritu.metaValue}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
