import type { ReactNode } from "react";

export const fieldClass =
  "w-full rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2.5 font-body text-body text-on-surface outline-none focus:border-primary";

export const primaryButton =
  "inline-flex items-center justify-center rounded-[0.125rem] bg-primary-container px-5 py-2.5 font-body text-label-sm uppercase tracking-wider text-on-primary transition hover:bg-primary disabled:opacity-60";

export const quietButton =
  "inline-flex items-center justify-center rounded-[0.125rem] border border-outline-variant px-4 py-2 font-body text-label-sm uppercase tracking-wider text-primary hover:border-primary";

interface FieldProps {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  autoComplete?: string;
  required?: boolean;
}

export function Field({
  label,
  name,
  type = "text",
  defaultValue,
  autoComplete,
  required = true,
}: FieldProps) {
  return (
    <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
      {label}
      <input
        className={fieldClass}
        name={name}
        type={type}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        required={required}
      />
    </label>
  );
}

export function Notice({
  tone,
  children,
  id,
}: {
  tone: "error" | "ok";
  children: ReactNode;
  id?: string;
}) {
  return (
    <p
      id={id}
      role={tone === "error" ? "alert" : "status"}
      className={`font-body text-body ${tone === "error" ? "text-tertiary" : "text-primary"}`}
    >
      {children}
    </p>
  );
}

export function PageIntro({
  eyebrow,
  title,
  lede,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
}) {
  return (
    <header className="mx-auto max-w-7xl px-5 pt-6 pb-4 md:px-10 lg:px-16">
      <p className="font-body text-label uppercase text-secondary">{eyebrow}</p>
      <h1 className="mt-2 font-display text-headline-lg text-primary">{title}</h1>
      {lede ? <p className="mt-3 max-w-2xl font-body text-body-lg text-on-surface-variant">{lede}</p> : null}
    </header>
  );
}
