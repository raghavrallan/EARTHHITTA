interface WordmarkProps {
  compact?: boolean;
}

export function Wordmark({ compact = false }: WordmarkProps) {
  return (
    <span className="flex items-center gap-3">
      <svg
        viewBox="0 0 32 32"
        aria-hidden="true"
        className={compact ? "h-6 w-6 text-primary" : "h-8 w-8 text-primary"}
      >
        <circle cx="16" cy="16" r="14.5" fill="none" stroke="currentColor" strokeWidth="1" />
        <path
          fill="currentColor"
          d="M16 5.5c.5 4.2 3.4 7.2 7 8.2-3.6 1-6.5 4-7 8.3-.5-4.3-3.4-7.3-7-8.3 3.6-1 6.5-4 7-8.2Z"
        />
      </svg>
      <span
        className={
          compact
            ? "font-display text-headline-sm tracking-tight text-primary"
            : "font-display text-headline-md tracking-tight text-primary"
        }
      >
        EARTHHITTA
      </span>
    </span>
  );
}
