# Design notes

Stitch project **Earthhitta Botanical Wellness Storefront** (`14477927101625137337`) is the visual source of truth. Screen inventory: [STITCH_DESIGN_INVENTORY.md](STITCH_DESIGN_INVENTORY.md).

## Static copy on `/shop`

These strings are hardcoded design copy in `app/shop/page.tsx`. They are **not** live batch stock, harvest data, or CMS fields.

| Element | Copy | Notes |
| --- | --- | --- |
| Batch 04 featured card | “Batch 04”, “/ 40 Crafted”, “Cured over 28 solar cycles in clay vats”, “Lunar Extraction”, “Current micro-brew lot” | Decorative grid card from Shop All Catalog. Product stock still comes from `products.stock`. |
| Micro-brew pull quote | “Prepared slowly over copper alembics and clay pots. Strictly limited to 40 bottles per brew.” | Philosophy-pattern quote band. Attribution is **Anita Bhalla** / Founder (owner exception; not the artboard herbalist name). |

## Owner exceptions (do not follow design here)

- Keep the live header.
- Cart requires login (no guest basket).
- Testimonials show real reviews only; empty state stays.
- Live ₹ promo rules; drop the design’s $75 free shipping, $150 gift, subscribe-and-save, and 2-day claims.
