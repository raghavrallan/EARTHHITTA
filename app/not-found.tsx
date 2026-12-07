import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-surface px-6 text-center">
      <div>
        <h1 className="font-display text-headline-lg text-primary">That page is not in the apothecary.</h1>
        <Link href="/" className="mt-4 inline-block font-body text-body text-primary">
          Return home
        </Link>
      </div>
    </main>
  );
}
