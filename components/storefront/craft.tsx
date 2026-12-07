import { Icon } from "@/components/storefront/icon";
import type { HomeContent } from "@/lib/types";

interface CraftProps {
  craft: HomeContent["craft"];
}

export function Craft({ craft }: CraftProps) {
  return (
    <section className="bg-surface-high px-5 py-16 md:px-10 lg:px-16 lg:py-24">
      <div className="mx-auto flex max-w-7xl flex-col gap-12">
        <div className="mx-auto max-w-2xl text-center">
          <span className="font-body text-label uppercase text-secondary">{craft.eyebrow}</span>
          <h2 className="mt-2 font-display text-headline-lg tracking-tight text-primary">{craft.title}</h2>
          <p className="mt-3 font-body text-body text-on-surface-variant">{craft.intro}</p>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {craft.steps.map((step) => (
            <article
              key={step.number}
              className="flex flex-col justify-between gap-4 rounded-xl bg-surface p-6 shadow-sm transition duration-300 hover:-translate-y-1"
            >
              <div>
                <span className="font-display text-headline-lg text-secondary-fixed-dim/60">{step.number}</span>
                <h3 className="mt-2 font-display text-headline-sm text-primary">{step.title}</h3>
                <p className="mt-2 font-body text-body text-on-surface-variant">{step.body}</p>
              </div>
              <div className="flex items-center gap-2 font-body text-label-sm uppercase tracking-wider text-secondary">
                <Icon name={step.icon} className="text-[18px]" />
                <span>{step.label}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
