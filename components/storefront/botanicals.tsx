import { Icon } from "@/components/storefront/icon";
import type { HomeContent } from "@/lib/types";

interface BotanicalsProps {
  botanicals: HomeContent["botanicals"];
}

export function Botanicals({ botanicals }: BotanicalsProps) {
  return (
    <section id="botanicals" className="bg-surface-container px-5 py-16 md:px-10 lg:px-16 lg:py-24">
      <div className="mx-auto flex max-w-7xl flex-col gap-12">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="font-body text-label uppercase text-secondary">{botanicals.eyebrow}</span>
            <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">
              {botanicals.title}
            </h2>
          </div>
          <p className="max-w-md font-body text-body text-on-surface-variant">{botanicals.intro}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {botanicals.items.map((item) => (
            <article
              key={item.name}
              className="flex flex-col gap-3 rounded-xl bg-surface p-4 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary-container text-primary">
                <Icon name={item.icon} className="text-[24px]" />
              </div>
              <div>
                <span className="font-body text-label-sm uppercase text-tertiary-container">
                  {item.origin}
                </span>
                <h3 className="mt-0.5 font-display text-headline-sm text-primary">{item.name}</h3>
                <p className="font-body text-label-sm text-on-surface-variant italic">{item.latin}</p>
              </div>
              <p className="font-body text-xs leading-5 text-on-surface-variant">{item.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
