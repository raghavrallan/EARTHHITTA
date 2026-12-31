"use client";

import { useLayoutEffect, useRef } from "react";

/** Google CSS with font-display:block — short invisible period, no ligature-text flash. */
export const MATERIAL_SYMBOLS_STYLESHEET_HREF =
  "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0&display=block";

const ICONS_READY_ATTR = "data-icons-ready";
const ICONS_FAILED_ATTR = "data-icons-failed";
/** After a successful stylesheet load, wait this long for the face before revealing. */
const FONT_LOAD_MS = 2000;
/**
 * Soft timeout: mark timed-out / data-icons-failed so icon-only controls show
 * aria-label text. A late successful `load` may still recover from timed-out.
 * A real `error` latches permanently and ignores later load.
 */
const FAILSAFE_MS = 3000;

/** Explicit load phase — `error` is terminal; `timed-out` is recoverable. */
type IconsPhase = "pending" | "ready" | "timed-out" | "error";

function revealIcons() {
  document.documentElement.setAttribute(ICONS_READY_ATTR, "true");
  document.documentElement.removeAttribute(ICONS_FAILED_ATTR);
}

function markIconsFailed() {
  document.documentElement.setAttribute(ICONS_FAILED_ATTR, "true");
}

/** Best-effort: stylesheet may have failed before the effect attached listeners. */
function stylesheetAlreadyFailed(href: string): boolean {
  for (const entry of performance.getEntriesByName(href)) {
    if (entry.entryType !== "resource") continue;
    const timing = entry as PerformanceResourceTiming & { responseStatus?: number };
    if (typeof timing.responseStatus === "number") {
      if (timing.responseStatus === 0 || timing.responseStatus >= 400) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Loads Material Symbols without a render-blocking stylesheet.
 *
 * React 19 server components cannot attach `onLoad` handlers, and an inline
 * `onload=""` string is brittle. A tiny client component starts the link as
 * `media="print"` (non-blocking for screen paint), then swaps to `media="all"`
 * once the sheet is ready — including the case where load finished before
 * hydration (cached CSS). Icons stay hidden until the face is ready so
 * ligature names do not flash.
 *
 * Load and error are handled only via native `addEventListener` in the mount
 * effect (no React `onLoad` / `onError` props). Soft fail (~3 s): phase
 * `timed-out` + `data-icons-failed` so `.icon-only` shows `aria-label` text; a
 * late `load` recovers. A real `error` sets phase `error` (errorLocked) and
 * ignores later loads.
 *
 * Material Symbols is not in `next/font/google` for this Next version; self-host
 * via `next/font/local` would need a maintained glyph subset and was rejected
 * for more moving parts. React `precedence` would suspend the tree on the
 * stylesheet — worse for first paint of chrome that uses icons.
 */
export function MaterialSymbolsLink() {
  const linkRef = useRef<HTMLLinkElement>(null);
  const failsafeRef = useRef<number | null>(null);
  const phaseRef = useRef<IconsPhase>("pending");

  useLayoutEffect(() => {
    const link = linkRef.current;
    if (!link) return;

    const clearFailsafe = () => {
      if (failsafeRef.current != null) {
        window.clearTimeout(failsafeRef.current);
        failsafeRef.current = null;
      }
    };

    const activate = (target: HTMLLinkElement) => {
      // Permanent error latch: a real error ignores later load.
      const errorLocked = phaseRef.current === "error";
      if (errorLocked || phaseRef.current === "ready") {
        return;
      }

      clearFailsafe();
      if (target.media !== "all") {
        target.media = "all";
      }

      // timed-out (and pending) may recover — clear failed before reveal.
      document.documentElement.removeAttribute(ICONS_FAILED_ATTR);

      const timeout = window.setTimeout(() => {
        phaseRef.current = "ready";
        revealIcons();
      }, FONT_LOAD_MS);

      const done = () => {
        window.clearTimeout(timeout);
        if (phaseRef.current === "error") {
          return;
        }
        phaseRef.current = "ready";
        revealIcons();
      };

      if (document.fonts?.load) {
        void document.fonts
          .load('24px "Material Symbols Outlined"')
          .then(done)
          .catch(done);
        return;
      }
      done();
    };

    const fail = () => {
      if (phaseRef.current !== "pending") {
        return;
      }
      clearFailsafe();
      phaseRef.current = "timed-out";
      markIconsFailed();
    };

    const handleLoad = () => activate(link);
    const handleError = () => {
      clearFailsafe();
      // Permanent: errorRef / errorLocked — later load must not recover.
      phaseRef.current = "error";
      markIconsFailed();
    };

    link.addEventListener("load", handleLoad);
    link.addEventListener("error", handleError);

    // Sheet already loaded before mount (cache / race ahead of hydration).
    if (link.sheet || link.media === "all") {
      activate(link);
    } else if (stylesheetAlreadyFailed(link.href)) {
      // Sheet already errored before listeners attached.
      handleError();
    } else {
      failsafeRef.current = window.setTimeout(fail, FAILSAFE_MS);
    }

    return () => {
      clearFailsafe();
      link.removeEventListener("load", handleLoad);
      link.removeEventListener("error", handleError);
    };
  }, []);

  return (
    <link
      ref={linkRef}
      rel="stylesheet"
      href={MATERIAL_SYMBOLS_STYLESHEET_HREF}
      media="print"
    />
  );
}
