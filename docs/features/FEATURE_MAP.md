# Feature map

This is the living list of Earthhitta features. `docs/audit/FEATURE_AUDIT.md` is the December 2026 browser record. Do not copy that file into this one.

Each feature is one `feature` block. The fields and the checker are documented in `.cursor/skills/feature-tests/SKILL.md`.

`tested` means the test file on that block exists. `built` means the behavior is in the app and no feature test covers it. `partial` means part of the behavior is still missing. `external` means the feature calls Razorpay or Shiprocket and those keys are unset, so the block is not marked tested.

```feature
id: no-service-role-fallback
status: tested
code: lib/env.ts, proxy.ts, lib/supabase/service.ts, app/api/razorpay/webhook/route.ts, app/checkout/actions.ts, app/admin/operations/actions.ts
test: tests/features/no-service-role-fallback.test.ts
assertion: Public clients never use the service-role key; proxy fails closed with a generic 500; missing service-role yields webhook throw/5xx and plain checkout/desk errors without env names.
```

```feature
id: catalog-anon-published-only
status: tested
code: lib/queries/catalog.ts, lib/supabase/public.ts, lib/env.ts
test: tests/commerce.mjs
assertion: An anonymous client cannot read an unpublished product row (RLS published gate under the anon key).
```

```feature
id: catalog-home
status: tested
code: app/page.tsx, components/storefront/home-screen.tsx, components/storefront/product-grid.tsx, lib/queries/home.ts, lib/catalog.ts, app/api/home/route.ts
test: tests/features/catalog-home.test.ts
assertion: A formulation with no ratings has a null average, the average is the mean of the ratings, the home filter keeps one ritual, and one formulation is labeled in the singular.
```

```feature
id: shop-search
status: tested
code: app/shop/page.tsx, app/shop/[slug]/page.tsx, app/search/page.tsx, app/products/[slug]/page.tsx, components/storefront/product-detail.tsx, lib/queries/catalog.ts, lib/queries/product-page.ts, lib/catalog.ts
test: tests/features/shop-search.test.ts
assertion: Shop keeps a known ritual and sort, falls back when they are unknown, keeps those fields on later pages, and strips wildcard characters from a search term.
```

```feature
id: shop-facets
status: tested
code: app/shop/page.tsx, lib/catalog.ts, lib/queries/catalog.ts
test: tests/features/shop-facets.test.ts
assertion: /shop collection facet and in_stock filter parse via shopFacetsQuery/shopPageHref/shopClearHref; listCatalog filters by collection slug and stock > 0; pagination and facet chips preserve active params and reset page on facet change; unknown collection falls back cleanly; unpublished products never listed.
```

```feature
id: ritual-companions
status: tested
code: lib/catalog.ts, lib/queries/catalog.ts, app/products/[slug]/page.tsx, components/storefront/product-detail.tsx
test: tests/features/ritual-companions.test.ts
assertion: rankCompanionProducts excludes self and unpublished, ranks same-ritual ahead of same-collection fallback, dedupes with ritual winning, and caps at 3; listCompanionProducts fetches published ritual-or-collection candidates; PDP ritual-pairing section hides when empty.
```

```feature
id: collection-pages
status: tested
code: app/shop/[slug]/page.tsx, components/storefront/collection-view.tsx, components/storefront/collection-faq.tsx, lib/collection-pages.ts, lib/queries/catalog.ts
test: tests/features/collection-pages.test.ts
assertion: Teas, face oils, and hair and lip each have Stitch section copy, and the FAQ accordion splits /pages/faq body paragraphs on the first question mark.
```

```feature
id: bag
status: tested
code: app/cart/page.tsx, app/actions.ts, app/api/cart/route.ts, components/storefront/cart-editor.tsx, components/storefront/bag-quote.tsx, components/storefront/add-button.tsx, lib/queries/commerce.ts, lib/validation.ts
test: tests/commerce.mjs
assertion: A new account receives a bag, Mindful Herbal Tea can be added to it, and that line is what the order sells.
```

```feature
id: checkout
status: tested
code: app/checkout/page.tsx, app/checkout/actions.ts, components/storefront/checkout-form.tsx, components/storefront/bag-quote.tsx, lib/payments/open-checkout.ts, lib/queries/commerce.ts, supabase/migrations/20261208013000_place_order_phone.sql, supabase/migrations/20261210120000_cancel_order_nonblocking_shipment.sql
test: tests/commerce.mjs
assertion: place_order rejects a phone with fewer than 10 digits, stores a valid phone, reduces stock, hides the order from another customer, ships free at ₹75, and charges ₹8 below that; unpaid cancel past a single queued or failed null-awb shipment marks that shipment cancelled and restores stock, while an AWB or a paid order leaves order and shipment unchanged.
```

```feature
id: auth-account
status: tested
code: app/login/page.tsx, app/register/page.tsx, app/forgot-password/page.tsx, app/reset-password/page.tsx, app/auth/actions.ts, app/auth/callback/route.ts, app/account/layout.tsx, app/account/page.tsx, app/account/profile/page.tsx, app/account/orders/page.tsx, app/account/orders/[id]/page.tsx, app/account/actions.ts, components/account/order-card.tsx, components/storefront/session-chrome.tsx, components/storefront/store-frame.tsx, lib/auth.ts, lib/queries/account.ts, lib/queries/commerce.ts, lib/account.ts, lib/navigation.ts, lib/validation.ts, proxy.ts
test: tests/features/auth-account.test.ts
assertion: Sign-in stays on an in-app next path, account checkout cart and the desk require a session, only an admin enters the desk including /admin/reviews and /admin/orders/export, account own-data reads (orders, returns on /account/orders/[id], profile) stay filtered to the caller's id even when the viewer is an admin, cancelled orders are left out of the amount spent, orderStatusLabel maps expired/placed/fulfilled/cancelled, paymentLabel Failed pairs as status · payment on cards, and shipmentBlocksCancel plus canCancelAccountOrder match cancel_order (unpaid placed with null/queued/failed null-awb shows Cancel; paid, non-placed, awb, or booked/shipped hides it).
```

```feature
id: auth-request-dedupe
status: tested
code: lib/auth.ts, lib/queries/account.ts, lib/queries/commerce.ts, proxy.ts, app/account/layout.tsx, app/account/profile/page.tsx, app/account/orders/page.tsx, app/account/orders/[id]/page.tsx, app/products/[slug]/page.tsx, components/storefront/session-chrome.tsx
test: tests/features/auth-request-dedupe.test.ts
assertion: Per-request getAuthUser/getProfile/getCartCount share one auth.getUser via React cache(); proxy keeps getUser (not getClaims), never forwards user id/email/token headers, still gates /account /cart /checkout /admin and skips public api/static; account *FromSession helpers (and loadCanReviewFromSession) filter by the cookie-session user id so an admin /account cannot see other users' profile/orders/reviews/returns, foreign order ids 404, and missing session makes no query.
```

```feature
id: auth-confirmation-redirect
status: tested
code: lib/auth-redirect.ts, app/auth/actions.ts, app/auth/callback/route.ts
test: tests/features/auth-confirmation-redirect.test.ts
assertion: Signup confirmation and password-reset emails use authCallbackUrl so production links stay on NEXT_PUBLIC_SITE_URL or the production site origin, never a request Host *.vercel.app URL; callback defaults next to /account, sanitizes via safeNext, and missing or failed code redirects to /login?error=link on the canonical origin.
```

```feature
id: auth-password-reset-pages
status: tested
code: app/forgot-password/page.tsx, app/reset-password/page.tsx, app/login/page.tsx, app/auth/actions.ts, app/auth/callback/route.ts, components/auth/forms.tsx, components/auth/auth-flash.tsx, components/auth/auth-panel.tsx, lib/auth.ts, lib/auth-access.ts, lib/auth-callback-errors.ts, lib/auth-recovery-session.ts, lib/validation.ts, lib/navigation.ts, lib/security-headers.ts, lib/types.ts
test: tests/features/auth-password-reset-pages.test.ts
assertion: Forgot-password returns one success shape for existing and unknown emails; expired /reset-password never reads email from the URL; page and updatePassword require a recovery-only AMR session decoded from the same cookie access token Auth validated (amr method recovery within 15 minutes) so password, otp, stale recovery, missing session, and a user whose accessToken is null are all rejected and never call updateUser; a recovery token whose sub does not match the user is also rejected; on success signs out to /login?reset=1 with AuthFlash reset copy; resetPasswordSchema matches signup password rules plus confirm; callback exchanges PKCE code only and maps provider error/error_description to error=link|denied without echoing raw text; sanitizeNextPath keeps same-origin relative next only; customer copy has no mail-catcher/Supabase jargon; commerce.mjs asserts updateUser without a session cannot change the password.
```

```feature
id: auth-email-templates
status: tested
code: supabase/templates/confirmation.html, supabase/templates/recovery.html, supabase/config.jsonc
test: tests/features/auth-email-templates.test.ts
assertion: Confirm signup and Reset password Auth emails use branded Earthhitta HTML (parchment card, forest-green CTA, {{ .ConfirmationURL }} only) wired under auth.email.template.confirmation and auth.email.template.recovery in supabase/config.jsonc.
```

```feature
id: auth-signup-toast-redirect
status: tested
code: app/auth/actions.ts, app/login/page.tsx, components/auth/auth-flash.tsx, components/auth/forms.tsx, components/ui/toast.tsx, app/globals.css
test: tests/features/auth-signup-toast-redirect.test.ts
assertion: Confirmation-required signUp redirects to /login?registered=1, keeps a non-default safe next, never puts PII in the URL, and login shows a toast with role/aria-live plus a persistent notice (and an error=link toast/notice).
```

```feature
id: auth-signup-no-enumeration
status: tested
code: app/auth/actions.ts
test: tests/features/auth-signup-no-enumeration.test.ts
assertion: signUp treats Auth user_already_exists / email_exists (and the exact GoTrue message User already registered) like confirmation-required success with the same /login?registered=1 redirect and no distinguishable copy; other signup errors stay generic.
```

```feature
id: auth-signup-existing-account-copy
status: tested
code: app/login/page.tsx, components/auth/auth-flash.tsx, components/ui/toast.tsx
test: tests/features/auth-signup-existing-account-copy.test.ts
assertion: /login?registered=1 toast and notice keep inbox confirmation wording and add a calm same-for-everyone hint to sign in or /forgot-password if no email arrives, without inspecting whether the email already has an account.
```

```feature
id: oauth-consent
status: tested
code: lib/oauth.ts, app/oauth/consent/page.tsx, app/oauth/consent/actions.ts, app/oauth/consent/consent-form.tsx, lib/seo.ts, lib/navigation.ts, lib/supabase/server.ts, components/auth/auth-panel.tsx
test: tests/features/oauth-consent.test.ts
assertion: /oauth/consent validates authorization_id, redirects unauthenticated users through /login?next= back to consent, loads auth.oauth.getAuthorizationDetails on the session client, auto-redirects only to a safe Supabase redirect_url, and Approve/Deny call approveAuthorization/denyAuthorization with the same redirect gate; /oauth is privatePrefixes noindex and robots disallow.
```

```feature
id: customer-addresses
status: tested
code: supabase/migrations/20261224170000_customer_addresses.sql, app/account/addresses/page.tsx, app/account/addresses/actions.ts, components/account/account-nav.tsx, lib/validation.ts, lib/queries/account.ts
test: tests/features/customer-addresses.test.ts
assertion: Owner create/edit/delete/set-default on /account/addresses against customer_addresses with phone ≥10 digits and a single default per user; another signed-in user (including an admin on /account/addresses) sees zero rows because the list is filtered to the caller's id plus owner-only RLS; set_default_customer_address requires auth.uid ownership.
```

```feature
id: checkout-address-picker
status: tested
code: app/checkout/page.tsx, app/cart/page.tsx, components/storefront/checkout-form.tsx, app/checkout/actions.ts, lib/queries/account.ts
test: tests/features/checkout-address-picker.test.ts
assertion: Checkout and bag delivery forms load owner customer_addresses (default first), auto-select and prefill shipping inputs, allow manual entry or edits before submit, and still pass a plain-text snapshot into place_order with no address FK.
```

```feature
id: wishlist
status: tested
code: supabase/migrations/20261224180000_wishlist_items.sql, app/account/wishlist/page.tsx, app/account/wishlist/actions.ts, components/storefront/wishlist-button.tsx, components/storefront/product-detail.tsx, app/shop/page.tsx, components/account/account-nav.tsx, lib/queries/account.ts, lib/validation.ts
test: tests/features/wishlist.test.ts
assertion: Owner can save and remove published products on /account/wishlist with heart toggles on PDP and shop cards; wishlist reads filter to the caller's id plus owner-only RLS; unpublished products excluded on read; wishlist never reserves stock.
```

```feature
id: return-requests
status: tested
code: supabase/migrations/20261224190000_return_requests.sql, lib/returns.ts, lib/validation.ts, lib/account.ts, lib/queries/account.ts, app/account/orders/actions.ts, app/account/orders/[id]/page.tsx, components/account/return-request-panel.tsx, app/admin/returns/page.tsx, app/admin/returns/actions.ts, app/admin/desk-chrome.tsx
test: tests/features/return-requests.test.ts
assertion: Owner can submit one open return request when is_order_return_eligible is true (paid + delivered within 7 days of shipments.updated_at, no open/approved/completed sibling on that order); /account/orders/[id] lists return_requests filtered to the caller's id (admin account is own rows only; desk queue stays on /admin/returns); intake reads get_own_order_return_window; admin approve/reject/complete on /admin/returns; complete calls mark_order_returned once; stock restore only via that RPC.
```

```feature
id: pay-again
status: tested
code: lib/payments/pay-again.ts, lib/payments/open-checkout.ts, lib/payments/razorpay.ts, app/checkout/actions.ts, lib/queries/account.ts, app/account/orders/[id]/page.tsx, components/account/pay-again-button.tsx, components/storefront/checkout-form.tsx
test: tests/features/pay-again.test.ts
assertion: Own placed unpaid/failed orders under 30 minutes with expired_at null show Pay again; resumeOrderPayment reuses razorpay_order_id or stamps one atomically without place_order or stock change; paid expired cancelled and window-elapsed hide the control.
```

```feature
id: customer-order-shipment
status: tested
code: supabase/migrations/20261217110000_customer_order_shipment.sql, lib/queries/account.ts
test: tests/commerce.mjs
assertion: get_own_order_shipment returns only status/courier/awb for the owner's latest shipment by created_at; non-owner gets no row; anon execute is denied; customer select on shipments stays empty under shipments_admin.
```

```feature
id: reviews
status: tested
code: components/storefront/review-form.tsx, components/storefront/product-detail.tsx, app/products/[slug]/page.tsx, app/checkout/actions.ts, app/admin/reviews/page.tsx, app/admin/actions.ts, app/admin/desk.ts, lib/validation.ts, lib/catalog.ts, lib/reviews.ts, supabase/migrations/20261224200000_verified_buyer_reviews.sql
test: tests/features/reviews.test.ts
assertion: A review needs a rating from 1 to 5 and at least 20 characters, it opens only after the signed-in person's own paid non-cancelled order for that formulation and only once (admin PDP eligibility uses that admin's orders and review, not every customer's), isVerifiedBuyerOrder and pickReviewOrderContext prefer paid non-cancelled orders for desk context, shortOrderId and status formatters handle blank and long ids, mapListReviewRow exposes verifiedBuyer for the PDP badge, desk delete requires a review id with confirm copy that names the product and reviewer, and the storefront average drops when a moderated rating row is removed.
```

```feature
id: newsletter
status: tested
code: components/storefront/newsletter-form.tsx, app/actions.ts, app/api/newsletter/route.ts, lib/errors.ts, lib/validation.ts
test: tests/features/newsletter.test.ts
assertion: The harvest form stores a lowercased email and treats a duplicate as already joined.
```

```feature
id: newsletter-admin
status: tested
code: lib/newsletter.ts, app/admin/newsletter/page.tsx, app/admin/newsletter/export/route.ts, app/api/newsletter/unsubscribe/route.ts, app/admin/desk-chrome.tsx, supabase/migrations/20261224210000_newsletter_unsubscribe.sql
test: tests/features/newsletter-admin.test.ts
assertion: Admin newsletter desk lists subscribers with counts, status filter, email search, and CSV export behind requireAdmin; signed HMAC unsubscribe tokens set unsubscribed_at via the service-role client; tampered tokens return 400; insert RLS and duplicate-subscribe behavior stay unchanged.
```

```feature
id: inquiries
status: tested
code: lib/inquiries.ts, app/contact/page.tsx, app/contact/actions.ts, components/storefront/inquiry-form.tsx, app/admin/inquiries/page.tsx, app/admin/inquiries/actions.ts, app/admin/desk-chrome.tsx, lib/navigation.ts, supabase/migrations/20261224220000_inquiries.sql
test: tests/features/inquiries.test.ts
assertion: Public /contact validates with inquiryInputSchema and inserts via rate-limited submit_inquiry; anon cannot select inquiries; admin inbox lists, filters, searches, and marks resolved/reopened behind requireAdmin; DB coverage in tests/commerce.mjs for submit_inquiry rate limit, RLS, and admin resolve/reopen.
```

```feature
id: journal
status: tested
code: app/journal/page.tsx, app/journal/[slug]/page.tsx, app/admin/journal/page.tsx, app/admin/actions.ts, app/admin/desk.ts, lib/validation.ts, lib/journal.ts, components/storefront/editorial-article.tsx, lib/editorial.ts, lib/queries/content.ts, lib/queries/catalog.ts
test: tests/features/journal.test.ts
assertion: An essay needs a lowercase slug, a body of at least 20 characters, a read time from 1 to 60 minutes, and an optional author that blanks to null; first publish sets published_at, a published re-save keeps it, and unpublish clears it; parseJournalCategory/buildJournalIndex accept string or string[] without throwing and split featured/rest. The article layout parses optional `##` / `###` headings for a table of contents and does not invent headings for plain paragraphs.
```

```feature
id: collections-editor
status: tested
code: app/admin/collections/page.tsx, app/admin/actions.ts, lib/validation.ts
test: tests/features/collections-editor.test.ts
assertion: A collection keeps its nav name, accepts an optional page headline that blanks to null, and needs a lowercase slug.
```

```feature
id: policy-pages
status: tested
code: app/pages/[slug]/page.tsx, lib/navigation.ts
test: tests/features/policy-pages.test.ts
assertion: The policy routes are shipping, privacy, terms, and faq.
```

```feature
id: story
status: tested
code: app/story/page.tsx, components/storefront/story-screen.tsx, lib/story.ts, lib/queries/content.ts
test: tests/features/story.test.ts
assertion: The story page loads editorial slug story via getEditorial, resolveStoryHero applies Stitch image/alt/lede/kicker fallbacks, and StoryScreen keeps the six-section layout with four hero stats, three Law of 40 cards, four terroir cards, three notebooks, and shop/journal CTAs.
```

```feature
id: ingredients
status: tested
code: app/ingredients/page.tsx, components/storefront/ingredients-hero.tsx, components/storefront/ingredients-library.tsx, components/storefront/ingredients-ritus.tsx, components/storefront/ingredients-alchemy.tsx, components/storefront/ingredients-cta.tsx, lib/ingredients.ts, lib/queries/content.ts
test: tests/features/ingredients.test.ts
assertion: The ingredients page loads editorial slug ingredients and maps botanicals via mapBotanicalRow; botanicalCategoryFor places Amla under fruits and filters chips without dropping All; hero has four stats, six Ritus, four Clean Alchemy standards, and CTA links to /shop and /pages/faq.
```

```feature
id: admin-desk
status: tested
code: app/admin/layout.tsx, app/admin/page.tsx, app/admin/desk-chrome.tsx, app/admin/desk.ts, app/admin/desk-ui.tsx, app/admin/customers/page.tsx, app/admin/orders/page.tsx, app/admin/orders/[id]/page.tsx, app/admin/orders/detail.ts, app/admin/orders/export/route.ts, app/admin/products/page.tsx, app/admin/reviews/page.tsx, app/admin/collections/page.tsx, app/admin/journal/page.tsx, app/admin/seo/page.tsx, app/admin/operations/page.tsx, app/admin/actions.ts, components/admin/print-pack-slip.tsx, lib/validation.ts, lib/desk-helpers.ts
test: tests/features/admin-desk.test.ts
assertion: Desk search helpers cover order id_text fragments plus name email city phone packing address and item-name order ids via orderDeskSearchOr; odd or oversized q stays clean; DESK_PAGE_SIZE is 100 with incomplete-list warnings on desk lists; isPaidRevenueOrder and revenue unitsSold spentCents require payment_status paid, status not cancelled, and returned_at null matching product_units_sold while order counts stay non-cancelled; cancel visibility blocks in_transit delivered returned cancelled shipments; SEO 23505 maps via seoSaveMessage; formulationSaveMessage keeps the slug sentence; dashboard and orders date helpers cover from-only to-only both inclusive edges and reject impossible calendar days via shared isCalendarDate; orders date window keeps each valid end open-sided (both blank = no limit) via applyOrdersDateWindow; orderStatusParam and parseOrdersDeskQuery({ status: "expired" }) accept expired alongside placed fulfilled cancelled and reject unknown statuses; list and CSV export honor status=expired with q/from/to via the shared parse-eq-date-window pipeline and export href; ordersActionReturnQuery plus orderActionNotice preserve status/q/from/to/page on fulfill/cancel redirects and drop invalid or open-redirect-like return values while keeping path /admin/orders; stock=low keeps stock 0 and threshold rows on the paged products query; orders CSV includes Email Street and Postal code, excludes user_id payment_id idempotency, escapes formula-risk fields, and fetchAllCsvRows (CSV_EXPORT_PAGE_SIZE 1000) pages the full filtered set with created_at+id tiebreak so tied created_at rows across a page stay once each and order_items past 1000 until a short page; a search path must start with a slash; roleChangeAllowed is false for self.
```

```feature
id: admin-order-detail
status: tested
code: app/admin/orders/[id]/page.tsx, app/admin/orders/detail.ts, components/admin/print-pack-slip.tsx, app/admin/desk-chrome.tsx, app/globals.css
test: tests/features/admin-order-detail.test.ts
assertion: parseAdminOrderId rejects non-uuid strings; getAdminOrderDetail returns null for malformed/unknown uuid, maps address/lines/money/payment/Razorpay/latest shipment with distinct order_items ids, and throws a generic load error; in_transit labels as In transit; requireAdmin + cookie-session only; print hides desk chrome and DeskFrame uses print:block; pack-slip lines key on item.id; list/dashboard link to /admin/orders/[id].
```

```feature
id: admin-order-refund-notes
status: tested
code: app/admin/orders/[id]/page.tsx, app/admin/orders/actions.ts, app/admin/orders/refund-notes.ts, components/admin/order-refund-notes.tsx, lib/validation.ts, supabase/migrations/20261224120000_order_refund_notes.sql
test: tests/features/admin-order-refund-notes.test.ts
assertion: Admin can append and list manual refund notes on order detail; copy says out-of-band and no Razorpay refund; RLS allows only is_admin select/insert.
```

```feature
id: admin-mark-order-returned
status: tested
code: app/admin/orders/[id]/page.tsx, app/admin/orders/actions.ts, app/admin/orders/detail.ts, app/admin/desk.ts, components/admin/order-return-confirm.tsx, lib/validation.ts, supabase/migrations/20261224130000_mark_order_returned.sql
test: tests/features/admin-mark-order-returned.test.ts
assertion: Admin confirms post-ship return via mark_order_returned; first call restores stock and sets returned_at; second call is a no-op; unpaid or unshipped rejected; isPaidRevenueOrder and product_units_sold exclude returned_at; Shiprocket RTO alone does not restore stock.
```

```feature
id: stock-ledger
status: tested
code: supabase/migrations/20261224230000_stock_ledger.sql, lib/stock-ledger.ts, app/admin/actions.ts
test: tests/features/stock-ledger.test.ts
assertion: Append-only stock_ledger rows are written in the same transaction by place_order, cancel_order, expire_stale_orders, mark_order_returned, and admin_adjust_product_stock; admin SELECT via is_admin; direct client INSERT/UPDATE/DELETE denied; BEFORE UPDATE rejects mutation except orders ON DELETE SET NULL of order_id; saveProduct adjusts via the RPC; pure helpers cover reasons and delta math.
```

```feature
id: bulk-catalog
status: tested
code: lib/bulk-catalog.ts, app/admin/actions.ts, app/admin/products/page.tsx, components/admin/bulk-catalog-panel.tsx
test: tests/features/bulk-catalog.test.ts
assertion: Admin multi-select on /admin/products can publish, archive, or set stock for selected rows only; confirmation lists product names; negative or non-integer stock rejected; stock deltas call admin_adjust_product_stock with reason bulk; non-admin denied; pure helpers validate ids/actions/stock and compute deltas.
```

```feature
id: discount-codes
status: tested
code: supabase/migrations/20261225000000_discount_codes.sql, lib/discounts.ts, app/checkout/actions.ts, lib/payments/razorpay.ts
test: tests/features/discount-codes.test.ts
assertion: quote_amounts and place_order apply one SQL-computed percent or fixed promo with active window, max_uses, per_user_limit, and min_subtotal; post-discount total stays at or above minimum_order_cents; idempotent place_order does not double-increment used_count; Razorpay charges orders.total_cents; clients cannot forge discount amounts; admin-only RLS on discount_codes and discount_redemptions.
```

```feature
id: promo-desk
status: tested
code: lib/promo-desk.ts, app/admin/promos/page.tsx, app/admin/promos/actions.ts, app/admin/desk-chrome.tsx
test: tests/features/promo-desk.test.ts
assertion: Admin /admin/promos lists discount_codes with live used_count, create/edit/toggle-active behind requireAdmin, validates code charset and integer fields without z.coerce.number, maps duplicate code 23505 to a clean notice, and keeps admin-only RLS unchanged.
```

```feature
id: checkout-promo-ux
status: tested
code: lib/checkout-ux.ts, app/checkout/actions.ts, components/storefront/checkout-form.tsx, app/checkout/page.tsx, app/cart/page.tsx, components/storefront/cart-editor.tsx, components/storefront/bag-quote.tsx, lib/queries/commerce.ts
test: tests/features/checkout-promo-ux.test.ts
assertion: Cart and checkout share evaluateCartLineIssues / evaluateCheckoutGate so unpublished, OOS, and insufficient-stock lines plus a below-₹199 merchandise subtotal or post-discount total disable Place order with SQL-matching copy; previewCheckoutQuote applies one live quote_amounts promo without losing form state; bag edits invalidate a stale promo quote; bad codes show an inline error; quantities are never silently truncated.
```

```feature
id: formulations-dialog
status: tested
code: components/admin/formulation-dialog.tsx, components/admin/image-url-field.tsx, components/admin/essay-form.tsx, components/admin/clear-desk-draft.tsx, app/admin/actions.ts, app/admin/products/page.tsx, app/admin/operations/page.tsx, lib/errors.ts, lib/desk-helpers.ts
test: tests/features/formulations-dialog.test.ts
assertion: The dialog archives a formulation when the delete hits a foreign key, deletes it otherwise, the slug stays lowercase, the first Zod image-host message is surfaced for a bad image URL, formulationSaveMessage maps Zod and unique-violation without raw codes, and draftMatchesEdit / deskDraftFitsCookie gate cookie restore.
```

```feature
id: session-draft-snapshot
status: tested
code: lib/session-draft-snapshot.ts, components/admin/formulation-dialog.tsx, components/admin/essay-form.tsx
test: tests/features/session-draft-snapshot.test.ts
assertion: After a matching draft is read once, getSessionDraftSnapshot still returns that same restored draft (stable reference) when the sessionStorage key is removed, and a missing key or invalid JSON returns null without throwing.
```

```feature
id: product-units-sold
status: tested
code: supabase/migrations/20261210130000_product_units_sold.sql, app/admin/products/page.tsx
test: tests/commerce.mjs
assertion: product_units_sold counts payment_status paid and status not cancelled only; unpaid failed cancelled-unpaid and paid-then-cancelled contribute 0; non-admins are refused.
```

```feature
id: product-images
status: tested
code: lib/storage/product-images.ts, lib/validation.ts, app/admin/actions.ts, components/admin/image-url-field.tsx, components/admin/formulation-dialog.tsx, components/admin/essay-form.tsx, app/admin/journal/page.tsx, supabase/migrations/20261216193240_product_images_bucket.sql, supabase/migrations/20261216193245_product_images_drop_list_select.sql, supabase/migrations/20261216193400_product_images_admin_select.sql
test: tests/features/product-images.test.ts
assertion: validateImageUrl accepts https Google and this project's storage product-images URLs when NEXT_PUBLIC_SUPABASE_URL is set, rejects http and foreign hosts, uploadImageRejection and parseCatalogImageUploadMeta reject oversize and disallowed MIME while accepting exactly 5 MB and each allow-listed type, and journal shares the product-images bucket under journal/.
```

```feature
id: settings
status: tested
code: app/admin/settings/page.tsx, app/admin/actions.ts, lib/validation.ts
test: tests/features/settings.test.ts
assertion: Settings saves the announcement, free-shipping threshold, shipping amount, tax basis points, and low-stock threshold, and the write does not include currency.
```

```feature
id: settings-copy
status: tested
code: app/admin/settings/page.tsx, app/admin/actions.ts, lib/validation.ts
test: tests/features/settings-copy.test.ts
assertion: Admin settings edits sanctuary, footer, and newsletter store_settings copy behind requireAdmin; optional copy keys are omitted from settingsWrite when not provided so currency stays non-writable and existing callers keep working; announcement {{minimum_order}} stays intact.
```

```feature
id: home-cms
status: tested
code: lib/content-cms.ts, app/admin/content/page.tsx, app/admin/content/actions.ts, components/admin/content-forms.tsx, app/admin/desk-chrome.tsx
test: tests/features/home-cms.test.ts
assertion: Admin /admin/content edits botanicals, craft_steps, and editorial_pages behind requireAdmin with strict slug and sort-order validation, maps duplicate slug 23505 to a clean notice, revalidates home and editorial storefront routes, and keeps anon read-only RLS unchanged.
```

```feature
id: customer-detail
status: tested
code: supabase/migrations/20261225010000_customer_notes.sql, lib/customer-notes.ts, app/admin/customers/page.tsx, app/admin/customers/[id]/page.tsx, app/admin/customers/[id]/actions.ts
test: tests/features/customer-detail.test.ts
assertion: Admin /admin/customers/[id] shows profile summary, deep-links to /admin/orders?q=<email>, and reads/writes admin-only customer_notes behind requireAdmin; helpers cover UUID parse, note Zod schemas, ordersHref, and safe error map; actions insert/delete via cookie-session client with revalidatePath; DB coverage in tests/commerce.mjs for anon REVOKE ALL, customer RLS deny (including subject), admin CRUD, body CHECK, and set_customer_role intactness.
```

```feature
id: ist-reporting
status: tested
code: app/admin/desk.ts, app/admin/page.tsx, app/admin/orders/page.tsx, app/admin/orders/export/route.ts, app/admin/customers/[id]/page.tsx
test: tests/features/ist-reporting.test.ts
assertion: Desk dashboardRange, windowBounds, ordersDateIsoBounds, daily revenue bars, orders Date column, CSV Date column, and customer lastOrder use Asia/Kolkata (UTC+5:30) civil days so an order at 01:00 IST lands on the IST calendar day across /admin, /admin/orders, and CSV export; From/To controls are labeled (IST); revenue eligibility stays paid non-cancelled non-returned.
```

```feature
id: desk-phone-a11y
status: tested
code: lib/orphan-media.ts, lib/orphan-media-scan.ts, app/admin/desk-chrome.tsx, app/admin/orders/page.tsx, app/admin/products/page.tsx, app/admin/operations/page.tsx, app/admin/actions.ts, components/admin/bulk-catalog-panel.tsx, components/admin/operations-inventory.tsx, components/admin/formulation-dialog.tsx, components/ui/confirm-submit.tsx
test: tests/features/desk-phone-a11y.test.ts
assertion: Desk mobile nav wraps without horizontal clip; orders/products/operations stack on phone width with unique aria-labels that include the row name or order id; admin-only orphan product-images scan lists unreferenced objects under products/ and journal/ and deleteOrphanMedia re-checks all DB image URLs before remove so referenced files are never deleted.
```

```feature
id: security-headers
status: tested
code: lib/security-headers.ts, next.config.ts, proxy.ts, lib/navigation.ts, app/api/cart/route.ts, app/api/newsletter/route.ts
test: tests/features/security-headers.test.ts
assertion: HTML responses send nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options, HSTS on Vercel HTTPS, and an enforceable CSP allowing Razorpay Checkout.js, Supabase (hosted wildcards plus the exact NEXT_PUBLIC_SUPABASE_URL origin), allow-listed images, and Next/Tailwind inline assets; sanitizeNextPath rejects open redirects and allows in-app query strings with encoded spaces; cookie JSON mutations require same-origin Origin or Referer.
```

```feature
id: rls-audit
status: tested
code: lib/rls-audit.ts, supabase/migrations/20261225020000_rls_security_definer_hardening.sql, docs/SECURITY.md
test: tests/features/rls-audit.test.ts
assertion: Phase 3 table access matrix and every public SECURITY DEFINER function pin search_path with PUBLIC execute revoked; catalog expectations and hardened set_return_requests_updated_at revoke are exported for the stacked pnpm test:db negative RLS PR.
```

```feature
id: storefront-a11y
status: tested
code: lib/storefront-a11y.ts, app/globals.css, components/storefront/site-chrome.tsx, components/storefront/store-frame.tsx, components/storefront/cart-editor.tsx, components/storefront/wishlist-button.tsx, components/storefront/add-button.tsx, components/storefront/newsletter-form.tsx, components/storefront/product-grid.tsx, components/storefront/product-detail.tsx, components/storefront/checkout-form.tsx, components/storefront/collection-faq.tsx, components/storefront/collection-view.tsx, components/storefront/cancel-order.tsx, components/storefront/account-menu.tsx, components/storefront/inquiry-form.tsx, components/storefront/review-form.tsx, components/account/account-nav.tsx, components/account/order-card.tsx, components/account/pay-again-button.tsx, app/shop/page.tsx, app/shop/[slug]/page.tsx, app/account/addresses/page.tsx, app/account/wishlist/page.tsx, app/account/orders/[id]/page.tsx
test: tests/features/storefront-a11y.test.ts
assertion: Storefront skip-to-content and main landmark, unique aria-labels from lib/storefront-a11y helpers on cart qty/remove, wishlist, pagination, product links, address/order actions, promo controls, nav drawer focus trap with Escape and return focus, newsletter/inquiry/review useId fields, and focus-visible rings without changing the visual system.
```

```feature
id: cwv-caching-favicon
status: tested
code: lib/cwv-config.ts, next.config.ts, components/storefront/photo.tsx, components/storefront/hero.tsx, app/favicon.ico, app/icon.svg, app/apple-icon.png
test: tests/features/cwv-caching-favicon.test.ts
assertion: Brand favicon/icon/apple-icon match the Earthhitta wordmark palette; IMAGE_SIZES and preload wire into Photo; next/image formats and minimumCacheTTL come from cwv-config; routeCachePolicy keeps cart checkout account admin and api dynamic, with /api/home as an exact cacheable carve-out.
```

```feature
id: material-symbols-nonblocking
status: tested
code: app/layout.tsx, components/storefront/material-symbols-link.tsx, components/storefront/icon.tsx, app/globals.css
test: tests/features/material-symbols-nonblocking.test.ts
assertion: Root layout loads Material Symbols via a single client media=print→all link (display=block; load/error via effect listeners only; no inline onload) with icons hidden until data-icons-ready; an opaque Google Fonts resource-timing responseStatus 0 on mount does not set data-icons-failed, and after stylesheet load data-icons-ready is set with the failed flag absent; ~3s failsafe sets data-icons-failed (late load recovers) while a real error latches failed permanently; data-icons-failed shows icon-only aria-labels via .icon-only::after; noscript fallback; icon-only controls keep accessible names and ≥24px hit areas with decorative Icons aria-hidden.
```

```feature
id: public-catalog-cache
status: tested
code: lib/cache/public-catalog-tags.ts, lib/cache/public-catalog.ts, lib/cache/defer-public-read.ts, lib/queries/live-stock.ts, lib/queries/catalog.ts, lib/queries/home.ts, lib/queries/frame.ts, lib/queries/content.ts, lib/queries/product-page.ts, lib/supabase/public.ts, scripts/check-use-cache-public-client.mjs, components/storefront/store-frame.tsx, app/api/home/route.ts, app/admin/actions.ts, app/admin/content/actions.ts, app/checkout/actions.ts
test: tests/features/public-catalog-cache.test.ts
assertion: Public catalog/home/journal/SEO reads use "use cache" with createPublicClient only; stock stays live via live-stock overlay; prerender defers those reads with connection() under Suspense so the shell builds without a DB; admin mutations updateTag affected tags; lint guard rejects cookie createClient inside use cache files; commerce.mjs proves admin JWT can see seed drafts while anon published-filter reads cannot.
```

```feature
id: announcement
status: tested
code: lib/announcement.ts, lib/queries/frame.ts, lib/queries/home.ts, app/admin/settings/page.tsx
test: tests/features/announcement.test.ts
assertion: Storefront announcement copy replaces {{minimum_order}} from store_settings.minimum_order_cents, stays blank-safe when settings are missing, drops the over-amount phrase when the minimum is missing or not positive, and never invents a hardcoded rupee threshold.
```

```feature
id: razorpay
status: external
code: lib/payments/razorpay.ts, lib/payments/checkout.ts, lib/payments/open-checkout.ts, lib/payments/pay-again.ts, app/api/razorpay/webhook/route.ts, app/checkout/actions.ts, components/storefront/checkout-form.tsx, components/account/pay-again-button.tsx
test:
assertion: Checkout opens Razorpay only when the currency is INR and both keys are set, and only the webhook marks an order paid, which stays external because the keys are unset and the currency check reads the database. Late capture on expired stays refused for manual refund. Webhook DB error body contract is covered by razorpay-webhook-error-body. Pay-again reuses or stamps razorpay_order_id under the 30-minute window without stock change.
```

```feature
id: razorpay-webhook-error-body
status: tested
code: app/api/razorpay/webhook/route.ts
test: tests/features/razorpay-webhook-error-body.test.ts
assertion: Webhook capture/fail DB failures return HTTP 500 with a plain { error } JSON body and never include details or the raw Postgres error.message.
```

```feature
id: order-expiry
status: tested
code: supabase/migrations/20261217100000_expire_failed_payment_orders.sql, supabase/migrations/20261224160000_expire_stale_orders_email.sql, supabase/migrations/20261210050000_schedule_ops_crons.sql
test: tests/commerce.mjs
assertion: expire_stale_orders expires placed+unpaid and placed+failed older than 30 minutes and restores stock once, including when multiple expired orders share a product_id (stock rises by the sum of line qtys); a second run is a no-op; younger failed stay placed with stock held; paid placed never expire even when backdated; failed-to-paid under 30 minutes stays placed and still enqueues shipment; anon and authenticated cannot execute the function (service_role only).
```

```feature
id: email-hooks-idempotency-keys
status: tested
code: lib/email/hooks.ts
test: tests/features/email-hooks-idempotency-keys.test.ts
assertion: orderEmailIdempotencyKey builds order:{id}:confirmation, order:{id}:failed, and order:{id}:expired; buildOrderEmailPayload and buildOrderEmailEnqueueInput map template plus orderId orderIdText fullName for the outbox without logging recipients.
```

```feature
id: email-hooks-best-effort-enqueue
status: tested
code: lib/email/hooks.ts, lib/email/outbox.ts
test: tests/features/email-hooks-best-effort-enqueue.test.ts
assertion: enqueueEmailOutboxBestEffort catches outbox errors, logs only template orderId and a sanitized message (never to_email payload or secrets), and returns null without throwing so callers can keep their success path.
```

```feature
id: email-hook-order-confirmation
status: tested
code: lib/email/hooks.ts, app/api/razorpay/webhook/route.ts
test: tests/features/email-hook-order-confirmation.test.ts
assertion: Razorpay payment.captured that marks an order paid enqueues at most one order_confirmation via order:{id}:confirmation best-effort before shipment queue; unpaid place_order enqueues nothing; enqueue failure never changes the webhook ack path for a successful capture.
```

```feature
id: email-hook-payment-failed
status: tested
code: lib/email/hooks.ts, app/api/razorpay/webhook/route.ts
test: tests/features/email-hook-payment-failed.test.ts
assertion: Razorpay payment.failed flips unpaid to failed and enqueues at most one payment_failed via order:{id}:failed best-effort when the order is still placed+failed; paid cancelled or expired orders never receive payment-failed mail; enqueue failure never prevents the webhook 200 ack.
```

```feature
id: email-hook-order-expired
status: tested
code: lib/email/hooks.ts, supabase/migrations/20261224160000_expire_stale_orders_email.sql
test: tests/features/email-hook-order-expired.test.ts
assertion: expire_stale_orders best-effort enqueues order_expired with order:{id}:expired for genuinely expired unpaid or failed orders only; a second expiry run enqueues at most once; paid orders never receive expired mail; enqueue errors never abort stock restore or the expired_count return.
```

```feature
id: email-hook-shipment-booked
status: tested
code: lib/email/hooks.ts, lib/ops/jobs.ts
test: tests/features/email-hook-shipment-booked.test.ts
assertion: bookShipment best-effort enqueues shipment_booked via order:{id}:shipment after a new AWB is persisted; payload may include awb and courier; AWB short-circuit stays free of extra order reads; enqueue failure never rolls back booking or fails the ops job.
```

```feature
id: email-hook-order-cancelled
status: tested
code: lib/email/hooks.ts, app/admin/actions.ts, app/account/actions.ts, components/storefront/cancel-order.tsx
test: tests/features/email-hook-order-cancelled.test.ts
assertion: After cancel_order succeeds on desk or account paths, best-effort enqueues order_cancelled via order:{id}:cancelled; enqueue failure never fails the cancel action; cancel_order RPC failure does not enqueue; unpaid place_order in checkout/actions stays free of email hook imports.
```

```feature
id: email-hook-order-returned
status: tested
code: lib/email/hooks.ts, app/admin/orders/actions.ts
test: tests/features/email-hook-order-returned.test.ts
assertion: markOrderReturnedAction best-effort enqueues order_returned via order:{id}:returned only after mark_order_returned succeeds (including idempotent already-returned); RPC failure never enqueues; enqueue failure never fails the desk action.
```

```feature
id: admin-email-outbox
status: tested
code: app/admin/email/page.tsx, app/admin/email/actions.ts, app/admin/desk-chrome.tsx, lib/email/admin-outbox.ts
test: tests/features/admin-email-outbox.test.ts
assertion: /admin/email requires requireAdmin on page load and resend; zod status filter all/queued/sending/sent/failed maps sending to processing; table shows status template recipient order link attempts last error timestamps; Resend inserts a new email_outbox row with resend:{sourceId}:{iso} copying template recipient order_id payload; anon and non-admin never see the PII list; RLS on email_outbox is not weakened.
```

```feature
id: shiprocket-jobs
status: external
code: lib/delivery/shiprocket.ts, lib/ops/jobs.ts, app/api/ops/jobs/route.ts, app/admin/operations/actions.ts, scripts/run-jobs.mjs
test:
assertion: book_shipment refuses unless the order is paid in INR, the phone has at least 10 digits, and the Shiprocket settings are set, and short-circuits without calling Shiprocket when a shipment awb already exists; desk Retry re-queues failed jobs or marks done when awb exists; Run now claims up to 10 via runOpsJobs after requireAdmin; bearer auth on /api/ops/jobs stays 401 when missing or wrong; runner 5xx body is generic Failed to process ops jobs — stays external because booking still needs live keys and the database.
```

```feature
id: ops-jobs-desk-controls
status: tested
code: app/admin/operations/page.tsx, app/admin/operations/job-actions.ts, lib/ops/jobs.ts
test: tests/features/ops-jobs-desk-controls.test.ts
assertion: Operations jobs table selects payload and links payload.orderId to /admin/orders/[id]; failed rows offer Retry; Run now triggers runOpsJobs(10) after requireAdmin.
```

```feature
id: admin-error-boundary
status: tested
code: app/admin/error.tsx
test: tests/features/admin-error-boundary.test.ts
assertion: Desk throws under /admin render a section-named admin error boundary with Try again and a link to /admin; storefront app/error.tsx stays unchanged; UI never shows stacks, Postgres text, or PII.
```

```feature
id: ops-diagnostics-strip
status: tested
code: app/admin/operations/page.tsx, app/api/ops/jobs/route.ts
test: tests/features/ops-diagnostics-strip.test.ts
assertion: Operations shows read-only failed/queued/running counts and latest failure/run timestamps with no secrets; /api/ops/jobs 5xx returns a generic Failed to process ops jobs body while bearer 401 stays intact.
```

```feature
id: email-outbox-enqueue
status: tested
code: lib/email/outbox.ts, supabase/migrations/20261224140000_email_outbox.sql
test: tests/features/email-outbox-enqueue.test.ts
assertion: Service-role enqueue_email_outbox inserts a queued email_outbox row or returns the existing id on duplicate idempotency_key; admin can select via is_admin(); anon and customers cannot select or insert; helpers never log recipients or payloads.
```

```feature
id: email-provider-resend
status: tested
code: lib/email/provider.ts
test: tests/features/email-provider-resend.test.ts
assertion: Resend adapter uses native fetch to api.resend.com with Bearer auth and Idempotency-Key; EMAIL_PROVIDER defaults to resend and any other non-empty value fails closed; dry-run is active when RESEND_API_KEY is blank, EMAIL_DRY_RUN is true, or VERCEL_ENV is preview unless EMAIL_DRY_RUN is false; dry-run performs zero HTTP and logs only template plus outbox id; live failure returns a sanitized short error without secrets or PII.
```

```feature
id: email-templates
status: tested
code: lib/email/templates.ts
test: tests/features/email-templates.test.ts
assertion: renderEmailTemplate covers order_confirmation payment_failed order_expired shipment_booked order_cancelled and order_returned with HTML-escaped dynamic values, single-line subjects (CR/LF stripped from payload strings), and plain Earthhitta apothecary subject html and text copy.
```
```feature
id: email-outbox-send
status: tested
code: lib/email/outbox.ts
test: tests/features/email-outbox-send.test.ts
assertion: sendOutboxRow dry-run advances queued or processing rows to sent with zero HTTP and clears last_error; live success marks sent; live failure records sanitized last_error and follows the ops_jobs retry contract (60s backoff, failed at 5 attempts); logs never include recipients secrets or full bodies.
```

```feature
id: email-outbox-runner
status: tested
code: lib/email/outbox.ts, app/api/ops/email/route.ts, supabase/migrations/20261224150000_email_outbox_cron.sql
test: tests/features/email-outbox-runner.test.ts
assertion: runEmailOutboxBatch claims due queued rows via claim_email_outbox (FOR UPDATE SKIP LOCKED, status processing, attempts incremented once in SQL) then sendOutboxRow without double-increment; a throw on one claimed row is recovered with the 5-attempt retry contract and remaining claimed rows still run; returns claimed sent retried failed skipped counts only; pg_cron earthhitta-email-outbox posts /api/ops/email every minute using vault secret names earthhitta_site_url and earthhitta_cron_secret.
```

```feature
id: email-outbox-cron-auth
status: tested
code: lib/email/outbox.ts, app/api/ops/email/route.ts
test: tests/features/email-outbox-cron-auth.test.ts
assertion: isEmailOutboxCronAuthorized accepts only Authorization Bearer CRON_SECRET with a constant-time compare; GET and POST /api/ops/email return 401 Unauthorized with a generic JSON body when the bearer is missing or wrong and never leak the secret.
```

```feature
id: email-outbox-batch-size
status: tested
code: lib/email/outbox.ts
test: tests/features/email-outbox-batch-size.test.ts
assertion: clampEmailOutboxBatchSize and claim_email_outbox clamp the runner batch to 1 through 10 inclusive; 0 and negatives clamp to 1, undefined and non-finite values use default 10, so a cron tick stays within the Vercel Hobby timeout budget.
```

```feature
id: money-inr
status: tested
code: lib/money.ts
test: tests/features/money-inr.test.ts
assertion: formatMoney prints rupees, rupeesToPaise accepts a positive amount with at most two decimals, and parseMoneyCents accepts zero through the signed 32-bit paise limit.
```

```feature
id: validation
status: tested
code: lib/validation.ts
test: tests/features/validation.test.ts
assertion: A phone needs at least 10 digits and at most 40 characters, a bag line stays between 1 and 10, the product price is a trimmed string, the product form rejects a bad slug, name, stock, or weight, gallery urls stay on allowed hosts, and ritual or results json parses or becomes null.
```

```feature
id: pdp-content
status: tested
code: lib/queries/catalog.ts, lib/validation.ts, lib/types.ts, supabase/migrations/20261210140000_product_images.sql, supabase/migrations/20261210150000_product_variants.sql, supabase/migrations/20261210160000_products_ritual_steps.sql, supabase/migrations/20261210170000_products_results_panel.sql
test: tests/features/pdp-content.test.ts
assertion: Empty ritual_steps and results_panel values become null, and valid Stitch-shaped objects keep their steps and stats for the product page.
```

```feature
id: pdp-images-variants-rls
status: tested
code: supabase/migrations/20261210140000_product_images.sql, supabase/migrations/20261210150000_product_variants.sql
test: tests/commerce.mjs
assertion: Anon and customers see images and active variants only for published products, admins also see unpublished and inactive rows, and non-admins cannot insert update or delete either table.
```

```feature
id: vercel-ignore-script
status: tested
code: scripts/vercel-ignore.sh, vercel.json
test: tests/features/vercel-ignore-script.test.ts
assertion: vercel.json git.deploymentEnabled allows only main, shop-on-supabase, and release/* (default deny); ignoreCommand still skips non-allowlisted preview branches and docs/markdown/tests-only ranges since VERCEL_GIT_PREVIOUS_SHA; app or mixed ranges, missing ref or previous SHA, and production always build.
```

```feature
id: vercel-region
status: tested
code: vercel.json
test: tests/features/vercel-region.test.ts
assertion: vercel.json regions deep-equals ["bom1"] so serverless functions run in Mumbai next to hosted Supabase ap-south-1.
```

```feature
id: fk-covering-indexes
status: tested
code: supabase/migrations/20270101120000_fk_covering_indexes.sql
test: tests/features/fk-covering-indexes.test.ts
assertion: Migration file is only create index if not exists on customer_notes.author_id, order_refund_notes.created_by, and wishlist_items.product_id with no drop index, policy, function, grant, or DML; commerce.mjs asserts each FK has a leading-column index via pg_index.indkey[0]/pg_attribute, a user_id-led unique index does not count as covering product_id, the unindexed-FK query for those three returns 0 rows, and re-applying the SQL is a no-op that leaves policies and functions unchanged.
```

```feature
id: vercel-host-redirect
status: tested
code: lib/vercel-host-redirect.ts, next.config.ts
test: tests/features/vercel-host-redirect.test.ts
assertion: When VERCEL_ENV is production, next.config redirects() emits one permanent 308 from Host *.vercel.app to https://www.earthhitta.com/:path excluding /api and /_next; preview and unset VERCEL_ENV emit no host redirect so Preview deployments keep working.
```

```feature
id: seo-foundations
status: tested
code: lib/seo.ts, app/sitemap.ts, app/robots.ts, app/layout.tsx, app/products/[slug]/page.tsx, app/shop/[slug]/page.tsx
test: tests/features/seo-foundations.test.ts
assertion: Sitemap includes only published products (and collections plus published journal posts) via the anon client; robots disallows /admin /account /cart /checkout /api /oauth and references the sitemap; preview VERCEL_ENV is fully noindex; Product JSON-LD price matches displayed paise/100 INR and escapes less-than; private and auth pages set robots noindex; product and collection pages honour seo_entries path overrides.
```
