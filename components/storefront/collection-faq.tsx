"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/storefront/icon";

interface CollectionFaqProps {
  eyebrow: string;
  intro: string;
  entries: { question: string; answer: string }[];
}

export function CollectionFaq({ eyebrow, intro, entries }: CollectionFaqProps) {
  const [open, setOpen] = useState<number | null>(0);
  const baseId = useId();

  if (entries.length === 0) {
    return null;
  }

  return (
    <section className="bg-surface px-5 py-space-xl md:px-10 lg:px-16">
      <div className="mx-auto flex max-w-3xl flex-col gap-8">
        <div className="text-center">
          <span className="font-body text-label uppercase text-secondary">{eyebrow}</span>
          <h2 className="mt-2 font-display text-headline-lg tracking-tight text-primary">
            Frequently Asked Questions
          </h2>
          <p className="mt-3 font-body text-body text-on-surface-variant">{intro}</p>
        </div>
        <div className="divide-y divide-outline-variant/60 border-y border-outline-variant/60">
          {entries.map((entry, index) => {
            const expanded = open === index;
            const panelId = `${baseId}-panel-${index}`;
            const buttonId = `${baseId}-button-${index}`;
            return (
              <div key={entry.question}>
                <button
                  type="button"
                  id={buttonId}
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => setOpen(expanded ? null : index)}
                  className="flex w-full items-center justify-between gap-4 py-5 text-left"
                >
                  <span className="font-display text-headline-sm text-primary">{entry.question}</span>
                  <Icon name={expanded ? "remove" : "add"} className="shrink-0 text-[20px] text-primary" />
                </button>
                <p
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!expanded}
                  className="pb-5 font-body text-body leading-relaxed text-on-surface-variant"
                >
                  {entry.answer}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
