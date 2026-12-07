import { Icon } from "@/components/storefront/icon";
import type { HomeContent } from "@/lib/types";

interface TestimonialsProps {
  reflections: HomeContent["reflections"];
}

export function Testimonials({ reflections }: TestimonialsProps) {
  return (
    <section className="bg-surface-low px-5 py-16 md:px-10 lg:px-16 lg:py-24">
      <div className="mx-auto flex max-w-6xl flex-col gap-12">
        <div className="mx-auto max-w-xl text-center">
          <span className="font-body text-label uppercase text-secondary">{reflections.eyebrow}</span>
          <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">
            {reflections.title}
          </h2>
        </div>
        {reflections.items.length === 0 ? (
          <p className="text-center font-body text-body text-on-surface-variant">
            Reviews appear here after someone who ordered a formulation writes one.
          </p>
        ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {reflections.items.map((item) => (
            <figure
              key={`${item.name}-${item.product}`}
              className="flex flex-col justify-between gap-4 rounded-2xl bg-surface p-6 shadow-sm"
            >
              <div className="flex flex-col gap-3">
                <div className="flex text-primary" aria-label={`${item.rating} of 5`}>
                  {Array.from({ length: 5 }, (_, index) => (
                    <Icon
                      key={index}
                      name="star"
                      filled={index < item.rating}
                      className="text-[16px]"
                    />
                  ))}
                </div>
                <blockquote className="font-body text-body leading-relaxed text-on-surface italic">
                  {item.quote}
                </blockquote>
              </div>
              <figcaption className="flex items-center justify-between border-t border-primary/5 pt-4">
                <div>
                  <p className="font-body text-label text-primary">{item.name}</p>
                  <p className="font-body text-label-sm text-on-surface-variant">{item.place}</p>
                </div>
                <span className="font-body text-label-sm font-semibold uppercase text-tertiary-container">
                  {item.product}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
        )}
      </div>
    </section>
  );
}
