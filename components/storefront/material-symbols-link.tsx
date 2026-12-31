"use client";

import { useLayoutEffect, useRef } from "react";

/** Google CSS with font-display:block — short invisible period, no ligature-text flash. */
export const MATERIAL_SYMBOLS_STYLESHEET_HREF =
  "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0&display=block";

const ICONS_READY_ATTR = "data-icons-ready";
const REVEAL_MS = 2000;

function revealIcons() {
  document.documentElement.setAttribute(ICONS_READY_ATTR, "true");
}

function activateStylesheet(link: HTMLLinkElement) {
  if (link.media !== "all") {
    link.media = "all";
  }
  if (document.documentElement.getAttribute(ICONS_READY_ATTR) === "true") {
    return;
  }

  const timeout = window.setTimeout(revealIcons, REVEAL_MS);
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
 * Material Symbols is not in `next/font/google` for this Next version; self-host
 * via `next/font/local` would need a maintained glyph subset and was rejected
 * for more moving parts. React `precedence` would suspend the tree on the
 * stylesheet — worse for first paint of chrome that uses icons.
 */
export function MaterialSymbolsLink() {
  const ref = useRef<HTMLLinkElement>(null);

  useLayoutEffect(() => {
    const link = ref.current;
    if (!link) return;

    if (link.sheet || link.media === "all") {
      activateStylesheet(link);
      return;
    }

    const onLoad = () => activateStylesheet(link);
    link.addEventListener("load", onLoad);
    return () => link.removeEventListener("load", onLoad);
  }, []);

  return (
    <link
      ref={ref}
      rel="stylesheet"
      href={MATERIAL_SYMBOLS_STYLESHEET_HREF}
      media="print"
      onLoad={(event) => activateStylesheet(event.currentTarget)}
    />
  );
}
