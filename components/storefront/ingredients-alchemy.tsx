import { Icon } from "@/components/storefront/icon";

/** Exported for the ingredients feature test — length must match INGREDIENTS_ALCHEMY_STANDARDS_COUNT. */
export const INGREDIENTS_ALCHEMY_STANDARDS = [
  {
    icon: "science",
    title: "0% Synthetic Solvents",
    body: "Extracted solely via traditional copper alembic water steam, sunlight solar infusions, and cold wood-pressed organic seed oils.",
    note: "No Hexane or Petro-derivatives",
  },
  {
    icon: "terrain",
    title: "Single-Estate Wildcrafting",
    body: "Directly partnered with hereditary indigenous gatherers across Kashmir, Kerala, and Uttarakhand with full batch traceability.",
    note: "Fair Sourcing Trade",
  },
  {
    icon: "all_inclusive",
    title: "Whole-Plant Prana",
    body: "We retain the complete botanical matrix. Active plant molecules work in divine synergy with co-factors nature designed.",
    note: "Zero Isolated Stripping",
  },
  {
    icon: "shield",
    title: "Miron Biophotonic Glass",
    body: "Encased in genuine violet glass that filters visible light spectra while transmitting beneficial infrared and UVA wavelengths.",
    note: "Natural Preservation",
  },
] as const;

export function IngredientsAlchemy() {
  return (
    <section className="w-full bg-primary px-5 py-space-xl text-on-primary md:px-10 lg:px-16">
      <div className="mx-auto flex max-w-7xl flex-col gap-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="font-body text-label uppercase tracking-wider text-primary-fixed-dim">
            Absolute Formulation Discipline
          </p>
          <h2 className="mt-2 font-display text-headline-lg tracking-tight">
            The Clean Alchemy Standard: What We Never Touch
          </h2>
          <p className="mt-3 font-body text-body-lg text-primary-fixed-dim">
            True botanical luxury is defined not by what is added, but by the monastic purity of what
            is preserved.
          </p>
        </div>
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {INGREDIENTS_ALCHEMY_STANDARDS.map((item) => (
            <article key={item.title} className="flex flex-col gap-3 text-center md:text-left">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-primary-fixed md:mx-0">
                <Icon name={item.icon} className="text-[24px]" />
              </div>
              <h3 className="font-display text-headline-sm text-on-primary">{item.title}</h3>
              <p className="font-body text-body text-primary-fixed-dim">{item.body}</p>
              <p className="font-body text-label-sm uppercase tracking-wider text-primary-fixed">
                {item.note}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
