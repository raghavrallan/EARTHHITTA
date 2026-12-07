# Stitch design inventory

Project: Earthhitta Botanical Wellness Storefront  
Project id: `14477927101625137337`

Screens below are designs. Image files in the same project are photographs used inside those screens, not pages.

## Storefront

| Screen | Stitch screen id | App route |
| --- | --- | --- |
| EARTHHITTA — Flagship Store (Sidebar Nav) | `75903d28379f4f44bbefec17a9cb7729` | `/` |
| Flagship prototype duplicate | `0a7f389969c34719ae04f8e74f05d387` | Same home. Not a second page. |
| Shop All Catalog | `5dfe1e549ec645838944f503cb354045` | `/shop` |
| Product details, Kumkumadi | `443d73fba5ef44489a84b6605bb3f14e` | `/products/[slug]` |
| Teas collection | `c73c3834588e446e8d8d09dcc7604486` | `/shop/teas` |
| Face oils and ubtans | `6bf686783b554cd79b6769e6da2b82c8` | `/shop/face-oils-ubtans` |
| Hair and lip | `b5cc63a584f04417b6f1b72d55b47b87` | `/shop/hair-lip` |
| Cart and checkout | `4692245aa52347339b7bd8539409716c` | `/cart`, `/checkout` |
| Customer account | `e3d315fda70e4e8f9306580d0a8c9df1` | `/account` |
| Customer portal mobile | `f3bfbfbd1e164ab1bb2d771837fb784a` | Same account pages, responsive. Not a separate product. |
| Our Story | `a0d5b81ac8c2449ca6856f4370ebe6ad` | `/story` |
| Ingredients | `bb49a7b10da04cf8a5519b7674b52d14` | `/ingredients` |
| Botanical Journal list | `67dbece1e23c48668f449e53e01c26bb` | `/journal` |
| The Journal | `2da4bd456f99403aab4daedaa6cf1565` | `/journal` |
| Article, The Beauty of Slowing Down | `118e0ffe194a4935aa90e4458779ef52` | `/journal/[slug]` |

The home screen was the first implementation. Its section order is the reference for the storefront chrome: announcement, sidebar navigation, hero, philosophy, collections, craft, dispensary, botanicals, reflections, journal, sanctuary, footer.

## Admin

| Screen | Stitch screen id | App route |
| --- | --- | --- |
| Operations dashboard | `aa2186c309ae4e9d9953d7d15b52495b` | `/admin` |
| CRM | `659f346d81c54aa49e302b5ae636a8ee` | `/admin/customers` |
| Product catalog and inventory | `066f482419164119921c8037b18681b2` | `/admin/products` |
| Orders and fulfillment | `e088727e326e4271a7932cf8e854ed4d` | `/admin/orders` |
| Blog and CMS | `4166f98f36d646eab3ee4d4c97cdad57` | `/admin/journal` |
| SEO | `c673c2790d044bd4ab6d4442e9e14ec6` | `/admin/seo` |

Admin pages use the same type, color, and surface tokens as the shop. The desk takes the operations shell from these artboards: a rail on a wide screen, a top bar with the signed-in name and email, metric cards, and tables.

| Screen | What the desk uses |
| --- | --- |
| Operations dashboard | Date filter, revenue, order count, average order, new accounts, orders still placed, low stock, daily revenue, collection line totals, recent orders |
| CRM | Name, email, latest phone, order count, spend, last order, role |
| Product catalog and inventory | Name, collection, price, stock, published, units sold. New and Edit open a dialog. Archive hides the row. Delete of an ordered row archives it |
| Orders and fulfillment | Date, name, city, phone, items, total, payment, status, airway bill when a shipment has one. Fulfill and cancel stay on placed orders |
| Blog and CMS | Title and published. The essay editor stays |
| SEO | Path and title. The path editor stays. There is no score |

The artboard figures stay off the desk. So do dosha columns, batch logs, Stripe, and names that are not the signed-in admin. Newsletter subscribers stay a count on the dashboard. Delivery stays at `/admin/operations`, which is not one of these screens. Store settings are at `/admin/settings`. Currency is visible there, and that form does not save it.

## Pages the designs assume but do not draw

| Page | Why it exists |
| --- | --- |
| `/login` | Account, bag, and checkout require a session. |
| `/register` | A new ritualist needs an account. |
| `/forgot-password` | Recovery from the login page. |
| `/reset-password` | Landing page for the recovery email. |
| `/search` | The header search icon needs a destination. |
| `/account/orders` and `/account/orders/[id]` | The account screen is about orders. |
| `/pages/[slug]` | Footer policies: shipping, privacy, terms, and a short FAQ. |
| `/auth/callback` | Supabase exchanges the email link for a session. |

There is no Stitch screen for Instagram or Pinterest, and the shop has no accounts there. Those footer links are removed.
