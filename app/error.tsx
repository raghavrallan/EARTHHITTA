"use client";

interface ErrorPageProps {
  reset: () => void;
}

export default function ErrorPage({ reset }: ErrorPageProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface px-6 text-center">
      <p className="font-body text-label uppercase text-secondary">Apothecary</p>
      <h1 className="mt-3 font-display text-headline-lg text-primary">This page needs a quiet moment.</h1>
      <p className="mt-3 max-w-md font-body text-body text-on-surface-variant">
        The storefront could not be prepared. Try again, and the harvest will return.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-[0.125rem] bg-primary-container px-6 py-3 font-body text-label uppercase tracking-wider text-on-primary"
      >
        Try again
      </button>
    </main>
  );
}
