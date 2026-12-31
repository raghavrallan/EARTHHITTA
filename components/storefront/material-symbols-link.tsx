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
 * If the stylesheet errors, is blocked, or never loads, mark failed and keep
 * icons hidden — raw ligature words are worse than blank space. Icon-only
 * controls keep working via aria-label + ≥24×24 hit areas.
 */
const FAILSAFE_MS = 3000;

function iconsSettled() {
  const root = document.documentElement;
  return (
    root.getAttribute(ICONS_READY_ATTR) === "true" ||
    root.getAttribute(ICONS_FAILED_ATTR) === "true"
  );
}

function revealIcons() {
  document.documentElement.setAttribute(ICONS_READY_ATTR, "true");
  document.documentElement.removeAttribute(ICONS_FAILED_ATTR);
}

function markIconsFailed() {
  if (iconsSettled()) {
    return;
  }
  document.documentElement.setAttribute(ICONS_FAILED_ATTR, "true");
}

/**
 * Loads Material Symbols without a render-blocking stylesheet.
 *
 * React 19 server components cannot attach `onLoad` handlers, and an inline
 * `onload=""` string is brittle. A tiny client component starts the link as
 * `media="print"` (non-blocking for screen paint), then swaps to `media="all"`
 * once the sheet is ready — including the case where load finished before
 * hydration (cached CSS). Icons stay hidden until the face is ready so
 * ligature names do not flash. On `error` or if the sheet never loads (~3 s),
 * set `data-icons-failed` and keep icons hidden (do not flash ligature words).
 *
 * Material Symbols is not in `next/font/google` for this Next version; self-host
 * via `next/font/local` would need a maintained glyph subset and was rejected
 * for more moving parts. React `precedence` would suspend the tree on the
 * stylesheet — worse for first paint of chrome that uses icons.
 */
export function MaterialSymbolsLink() {
  const linkRef = useRef<HTMLLinkElement>(null);
  const failsafeRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const link = linkRef.current;
    if (!link) return;

    const clearFailsafe = () => {
      if (failsafeRef.current != null) {
        window.clearTimeout(failsafeRef.current);
        failsafeRef.current = null;
      }
    };

    const activate = () => {
      clearFailsafe();
      if (link.media !== "all") {
        link.media = "all";
      }
      if (iconsSettled()) {
        return;
      }

      const timeout = window.setTimeout(revealIcons, FONT_LOAD_MS);
      const done = () => {
        window.clearTimeout(timeout);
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
      clearFailsafe();
      markIconsFailed();
    };

    failsafeRef.current = window.setTimeout(fail, FAILSAFE_MS);

    if (link.sheet || link.media === "all") {
      activate();
      return clearFailsafe;
    }

    const onLoad = () => activate();
    const onError = () => fail();
    link.addEventListener("load", onLoad);
    link.addEventListener("error", onError);

    // If React already fired onLoad before this effect (cached CSS), sheet may exist.
    if (link.sheet) {
      activate();
    }

    return () => {
      clearFailsafe();
      link.removeEventListener("load", onLoad);
      link.removeEventListener("error", onError);
    };
  }, []);

  return (
    <link
      ref={linkRef}
      rel="stylesheet"
      href={MATERIAL_SYMBOLS_STYLESHEET_HREF}
      media="print"
      onLoad={(event) => {
        const link = event.currentTarget;
        if (failsafeRef.current != null) {
          window.clearTimeout(failsafeRef.current);
          failsafeRef.current = null;
        }
        if (link.media !== "all") {
          link.media = "all";
        }
        if (iconsSettled()) {
          return;
        }
        const timeout = window.setTimeout(revealIcons, FONT_LOAD_MS);
        const done = () => {
          window.clearTimeout(timeout);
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
      }}
      onError={() => {
        if (failsafeRef.current != null) {
          window.clearTimeout(failsafeRef.current);
          failsafeRef.current = null;
        }
        markIconsFailed();
      }}
    />
  );
}
