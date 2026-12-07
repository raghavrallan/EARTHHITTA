import type { ReactNode } from "react";

export function AuthPanel({
  eyebrow,
  title,
  lede,
  wide = false,
  children,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={`mx-auto w-full px-5 py-10 md:py-14 ${wide ? "max-w-xl" : "max-w-md"}`}>
      <p className="font-body text-label uppercase text-secondary">{eyebrow}</p>
      <h1 className="mt-2 font-display text-headline-md text-primary">{title}</h1>
      {lede ? <p className="mt-3 font-body text-body text-on-surface-variant">{lede}</p> : null}
      <div className="mt-8 flex flex-col gap-8">{children}</div>
    </section>
  );
}
