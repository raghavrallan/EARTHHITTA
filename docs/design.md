# Storefront design notes

Public pages follow Google Stitch project **Earthhitta Botanical Wellness Storefront** (`14477927101625137337`). Screen inventory: [STITCH_DESIGN_INVENTORY.md](STITCH_DESIGN_INVENTORY.md). Owner-accepted live exceptions (header, journal list chrome, founder, cart login, testimonials, ₹ promo rules) stay in product docs and are not re-litigated here.

## Follow-ups

| Area | Note |
| --- | --- |
| Journal article pairings | `/journal/[slug]` “Ritual Apothecary Pairings” uses `listPublishedProducts(3)` (first three by `sort_order`). Pairings keyed to the essay (or product mentions in body) need owner content or schema — not in the current UI-only pass. |
| Journal author row | Needs an author field on `journal_posts`. |
| Journal seasonal / pharmacopeia widgets | Stitch aside blocks need structured content before they ship. |
