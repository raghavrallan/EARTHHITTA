# Frontend audit

Public pages use the existing tokens in `app/globals.css`: primary `#1e3423`, surface `#fdf9ef`, Playfair Display, and Manrope. The flagship home still uses the section components from the first screen.

Interactive elements that used to do nothing now go somewhere:

- Search opens `/search`.
- Account opens `/login` or `/account`.
- The bag opens `/cart`.
- Collection tiles, journal cards, and the hero buttons are real routes.
- Footer policy links open `/pages/[slug]`.

Empty states are on the bag, the shop search, reviews, the journal, and the desk.

Loading text is the suspense fallback. `app/error.tsx` remains the calm retry for a failed render.

The admin desk is a rail, a top bar, and tables in the same type and color as the shop. Sample figures from the Stitch artboards are not shown.

`pnpm lint` passed. `pnpm exec tsc --noEmit` passed.
