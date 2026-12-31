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
 * Soft timeout: mark failed so icon-only controls show aria-label text instead of
 * blank glyphs. A late successful `load` still clears failed and reveals icons.
 * Only a real `error` leaves the sheet unable to recover.
 */
const FAILSAFE_MS = 3000;

type IconHandlers = {
  activate: (link: HTMLLinkElement) => void;
  fail: () => void;
};

function iconsReady() {
  return document.documentElement.getAttribute(ICONS_READY_ATTR) === "true";
}

function revealIcons() {
  document.documentElement.setAttribute(ICONS_READY_ATTR, "true");
  document.documentElement.removeAttribute(ICONS_FAILED_ATTR);
}

function markIconsFailed() {
  if (iconsReady()) {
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
 * ligature names do not flash.
 *
 * Soft fail (~3 s with no load, or `error`): set `data-icons-failed` so
 * `.icon-only` controls show their `aria-label` as visible text. A late `load`
 * after the soft timeout still clears failed and reveals glyphs. A real
 * `error` cannot recover.
 *
 * Material Symbols is not in `next/font/google` for this Next version; self-host
 * via `next/font/local` would need a maintained glyph subset and was rejected
 * for more moving parts. React `precedence` would suspend the tree on the
 * stylesheet — worse for first paint of chrome that uses icons.
 */
export function MaterialSymbolsLink() {
  const linkRef = useRef<HTMLLinkElement>(null);
  const failsafeRef = useRef<number | null>(null);
  const handlersRef = useRef<IconHandlers | null>(null);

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
      clearFailsafe();
      if (target.media !== "all") {
        target.media = "all";
      }
      // Late load after soft timeout must still reveal — only "ready" is terminal.
      if (iconsReady()) {
        return;
      }
      document.documentElement.removeAttribute(ICONS_FAILED_ATTR);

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

    handlersRef.current = { activate, fail };
    failsafeRef.current = window.setTimeout(fail, FAILSAFE_MS);

    const onLoad = () => activate(link);
    const onError = () => fail();
    link.addEventListener("load", onLoad);
    link.addEventListener("error", onError);

    if (link.sheet || link.media === "all") {
      activate(link);
    }

    return () => {
      clearFailsafe();
      link.removeEventListener("load", onLoad);
      link.removeEventListener("error", onError);
      handlersRef.current = null;
    };
  }, []);

  return (
    <link
      ref={linkRef}
      rel="stylesheet"
      href={MATERIAL_SYMBOLS_STYLESHEET_HREF}
      media="print"
      onLoad={(event) => handlersRef.current?.activate(event.currentTarget)}
      onError={() => handlersRef.current?.fail()}
    />
  );
}
