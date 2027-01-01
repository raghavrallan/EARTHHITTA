import { connection } from "next/server";

/**
 * `"use cache"` entries whose `cacheLife` is long enough to prerender are filled
 * during `next build` and become part of the static shell. CI Build has no
 * reachable Supabase, so those fills fail with `fetch failed`.
 *
 * Call this in an **uncached** scope, under `<Suspense>`, before a cached public
 * reader. Prerendering stops here; the fallback ships in the shell; the cached
 * read runs at request time and can still fill `"use cache"`.
 *
 * Do not call this inside a `"use cache"` function (`connection()` throws there).
 * Do not catch a cached-reader error inside `"use cache"` and return a fallback —
 * that would store the empty fallback and serve it later.
 */
export async function deferPublicCacheToRequest(): Promise<void> {
  await connection();
}
