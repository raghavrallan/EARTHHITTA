export function RouteLoading({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex min-h-[42vh] flex-col items-center justify-center gap-4 px-5 py-16 text-primary">
      <span className="relative grid h-20 w-20 place-items-center" aria-hidden="true">
        <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full">
          <circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.28" />
        </svg>
        <svg viewBox="0 0 64 64" className="earthhitta-loader-spin absolute inset-0 h-full w-full">
          <path
            d="M32 2a30 30 0 0 1 26 15"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="square"
          />
        </svg>
        <svg viewBox="0 0 32 32" className="earthhitta-loader-leaf h-10 w-10">
          <path
            fill="currentColor"
            d="M16 5.5c.5 4.2 3.4 7.2 7 8.2-3.6 1-6.5 4-7 8.3-.5-4.3-3.4-7.3-7-8.3 3.6-1 6.5-4 7-8.2Z"
          />
        </svg>
      </span>
      <p className="font-body text-label uppercase text-secondary">{label}</p>
    </div>
  );
}
