import type { ReactNode } from "react";

export const deskHead = "px-3 py-3 text-left font-body text-label-sm uppercase tracking-wider text-secondary";

export const deskCell = "border-t border-outline-variant/60 px-3 py-3 align-top font-body text-body text-on-surface";

export function DeskTable({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-outline-variant/70 bg-surface-low">
      <table className={`w-full border-collapse ${className ?? "min-w-[44rem]"}`}>{children}</table>
    </div>
  );
}

export function DeskNotice({ notice, className }: { notice?: string; className?: string }) {
  if (!notice) {
    return null;
  }
  return (
    <p role="status" className={`font-body text-body text-primary ${className ?? ""}`}>
      {notice}
    </p>
  );
}

export function DeskPanel({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <section id={id} className="rounded-2xl border border-outline-variant/70 bg-surface-low p-4 md:p-5">
      {children}
    </section>
  );
}

export function LowMark() {
  return <span className="ml-2 font-body text-label-sm uppercase tracking-wider text-tertiary">Low</span>;
}

export function MetricCard({
  label,
  value,
  detail,
  comparison,
}: {
  label: string;
  value: string;
  detail?: string;
  comparison?: string;
}) {
  return (
    <div className="rounded-2xl border border-outline-variant/70 bg-surface-low p-4">
      <dt className="font-body text-label-sm uppercase tracking-wider text-secondary">{label}</dt>
      <dd className="mt-2 font-display text-headline-sm text-primary tabular-nums">{value}</dd>
      {detail ? <dd className="mt-2 font-body text-label-sm text-on-surface-variant">{detail}</dd> : null}
      {comparison ? <dd className="mt-1 font-body text-label-sm text-on-surface-variant">{comparison}</dd> : null}
    </div>
  );
}

export function EmptyNote({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={`font-body text-body text-on-surface-variant ${className ?? ""}`}>{children}</p>;
}

export function IncompleteNote({
  loaded,
  total,
  page,
  prevHref,
  nextHref,
}: {
  loaded: number;
  total: number | null | undefined;
  page: number;
  prevHref?: string;
  nextHref?: string;
}) {
  const totalLabel = typeof total === "number" ? String(total) : "more than shown";
  return (
    <p role="status" className="font-body text-body text-on-surface-variant">
      Showing {loaded} row{loaded === 1 ? "" : "s"} on page {page}
      {typeof total === "number" ? ` of ${totalLabel}` : ""}. This list is incomplete — use search or another page so
      rows are not silently omitted.
      {prevHref || nextHref ? (
        <>
          {" "}
          {prevHref ? (
            <a href={prevHref} className="text-primary underline-offset-2 hover:underline">
              Previous
            </a>
          ) : null}
          {prevHref && nextHref ? " · " : null}
          {nextHref ? (
            <a href={nextHref} className="text-primary underline-offset-2 hover:underline">
              Next
            </a>
          ) : null}
        </>
      ) : null}
    </p>
  );
}
