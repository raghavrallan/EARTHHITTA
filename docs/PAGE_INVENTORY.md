# Page inventory

Status values: planned, built, verified. Verified means a person or an automated check exercised the route against the local database. The audit file is the place that moves a row to verified.

| Page | Purpose | Stitch reference | Connects to | Main interactions | Backend | Auth | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | Flagship home | Flagship store | Shop, story, journal, cart, login | Filter formulations, add to bag, subscribe | Products, editorial, settings, reviews, newsletter | Public | Built |
| `/shop` | All published formulations | Shop All | Product, collections | Search, ritual filter, sort, page | `products` | Public | Built |
| `/shop/[slug]` | One collection | Teas, face, hair screens | Product | Same filters inside one collection | `collections`, `products` | Public | Built |
| `/products/[slug]` | Formulation detail | Kumkumadi detail | Cart, shop, ingredients, reviews | Breadcrumb, photograph, rupee price, quantity, add to bag, craft steps, botanicals named in the copy, other formulations, review after purchase | `products`, `product_reviews`, `craft_steps`, `botanicals`, `editorial_pages`, orders | Public read. Review requires a session and an order | Built |
| `/search` | Search shop and journal | Header search icon | Product, article | Query string | `products`, `journal_posts` | Public | Built |
| `/cart` | Bag and delivery form | Cart and checkout | Checkout, product, order | Quantity steppers, remove, photos, quote, and the same delivery form as checkout | `carts`, `cart_items`, `place_order` | Session | Built |
| `/checkout` | Delivery and place order | Cart and checkout | Order detail | Address and phone beside the bag. No card is charged unless the currency is INR and Razorpay keys are set | `place_order` | Session | Built |
| `/story` | Brand story | Our Story | Home, shop, journal | Read six Stitch sections: hero with stats, Kerala kitchen, Law of 40 Vessels, terroir cards, founder notebooks, closing CTA. Still loads `editorial_pages` slug `story` for kicker, subtitle, body, and image | `editorial_pages` | Public | Built |
| `/ingredients` | Provenance | Ingredients | Shop | Read botanicals | `editorial_pages`, `botanicals` | Public | Built |
| `/journal` | Essay list | Journal list | Article | Open an essay | `journal_posts` | Public | Built |
| `/journal/[slug]` | Essay | Article detail | Journal | Read | `journal_posts` | Public | Built |
| `/pages/[slug]` | Shipping, privacy, terms, FAQ | Footer, not a Stitch screen | Home | Read | `editorial_pages` | Public | Built |
| `/login` | Sign in | Missing from Stitch | Account, next URL | Email and password | Supabase Auth | Public | Built |
| `/register` | Create account | Missing from Stitch | Account | Name, email, password | Auth trigger creates profile and cart | Public | Built |
| `/forgot-password` | Request reset | Missing from Stitch | Email link | Email | Auth recovery | Public | Built |
| `/reset-password` | Choose a new password | Missing from Stitch | Account | New password | Auth update | Recovery session | Built |
| `/account` | Account home | Customer account | Orders, profile | Order count, open orders, amount spent, recent orders | `profiles`, `orders`, `order_items` | Session | Built |
| `/account/profile` | Profile | Customer account | Orders, cart, shop | Update name, change password after the current password matches, sign out. Also shows order figures, the latest delivery address and phone, the bag, own reviews, and formulations from the person's orders | `profiles`, `orders`, `order_items`, `carts`, `product_reviews` | Session | Built |
| `/account/orders` | Order history | Customer account | Order detail | List | `orders` | Session | Built |
| `/account/orders/[id]` | One order | Customer account | Shop, product | Photo, line summary, address, phone, payment status, totals. Cancel while placed. Other orders for this person | `orders`, `order_items`, `products`, `cancel_order` | Owner | Built |
| `/admin` | Operations | Dashboard | Orders, formulations | Date range (`from`, `to`; invalid calendar days fall back to the default window). Paid non-cancelled revenue and average (`isPaidRevenueOrder`); non-cancelled order count (includes unpaid); awaiting payment; new accounts; still placed; low stock; matching daily bars and collection line totals; recent orders | `orders`, `order_items`, `profiles`, `products`, `collections`, `newsletter_subscribers`, `store_settings` | Admin | Built |
| `/admin/customers` | CRM | CRM | Role change | Table: name, email, latest order phone, non-cancelled checkout count, paid non-cancelled spend, last order date, role. Search `q` on name or email. Role change confirms. Lists page when over the desk page size | `profiles`, `orders` | Admin | Built |
| `/admin/products` | Inventory | Catalog | Shop | Dialog: add, edit, archive (confirm), delete. Failed saves reopen with draft. Units sold from `product_units_sold` (paid non-cancelled). Search `q`. Paged list | `products`, `collections`, `store_settings` | Admin | Built |
| `/admin/orders` | Fulfillment | Orders | Fulfill paid placed; cancel unpaid placed without blocking shipment | Table: date, name, email, address, phone, items, total, payment, status, shipment (awb or status). Status filter. Search `q` matches `id_text`, name, email, address, city, phone, and item name (item-name pre-query capped at 200). Items/shipments load for the page’s order ids. Paged list | `orders`, `order_items`, `shipments` | Admin | Built |
| `/admin/operations` | Weights, delivery queue, jobs | Not a Stitch screen | Shiprocket, Razorpay | Dialog to add, edit, archive, or delete a formulation. Edit grams. Queue shipment only for placed+paid (confirm) | `products`, `collections`, `orders`, `ops_jobs`, `store_settings` | Admin | Built |
| `/admin/journal` | Essays | Blog CMS | Public journal | Table of title and published. Create and edit from the row. `published_at` set only on first publish. Search `q` | `journal_posts` | Admin | Built |
| `/admin/seo` | Titles and descriptions | SEO | Public metadata | Table of path and title. Edit updates by original path; new paths insert (duplicate path rejected); delete with confirm and not-found notice. Search `q` | `seo_entries` | Admin | Built |
| `/admin/settings` | Store settings | No separate artboard | Announcement, shipping, tax, low stock | Edit announcement, free-shipping threshold, shipping amount, tax basis points, and low-stock threshold. Currency is shown. The save does not write it | `store_settings` | Admin | Built |

Shared chrome on public pages: announcement from `store_settings`, the store menu, search, the account menu, and the bag. The account menu lists account, orders, profile, bag, shop, and sign out. An admin also sees the desk. A visitor sees sign in and create account. The bag count is the signed-in cart. A visitor sees zero until they sign in.

The desk shell is a left rail on a wide screen and a horizontal nav on a phone. Core links are Dashboard, Customers, Formulations, Orders, and Delivery. Content links are Journal and Search. System links are Settings and the shop. Orders shows the count of orders still `placed`. The top bar names the section, shows the signed-in name and email, includes Sign out, and sends `q` to the current list on customers, orders, formulations, journal, and search entries. Order search matches generated `orders.id_text` and item names on the server. Desk lists page with an incomplete warning when more rows exist than the page size.
