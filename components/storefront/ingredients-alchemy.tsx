import { Icon } from "@/components/storefront/icon";
import { INGREDIENTS_ALCHEMY_STANDARDS } from "@/lib/ingredients";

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
