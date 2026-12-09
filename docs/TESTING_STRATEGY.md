# Testing strategy

## Automated

`pnpm test:db` runs `tests/commerce.mjs` against the local database. It creates two throwaway accounts, adds Mindful Herbal Tea, places an order over the free-shipping threshold, checks stock, checks that a second customer cannot read the order, checks that the second customer cannot fulfill it, cancels and restores stock, then places a one-tin order and checks the ₹8 delivery. It deletes the accounts and orders afterward. Bag and checkout in the feature map point at this file.

`pnpm test:features` runs the tests in `tests/features/` and then `tests/check-feature-map.mjs`. The map is `docs/features/FEATURE_MAP.md`. Those tests cover rupee formatting, phone and product-form rules, home ratings and the ritual filter, shop query strings, sign-in redirects, review and harvest-list rules, desk dates and totals, formulation archive, settings without a currency write, essay fields, and the policy slug list. They do not open a browser. Bag and checkout stay on `tests/commerce.mjs`. Quote totals stay there too, because `quote_amounts` is SQL. Razorpay and Shiprocket are not run here while their keys are unset. Story and ingredients stay untested here because those pages only read the database.

`pnpm exec tsc --noEmit` and `pnpm lint` cover types and the lint rules.

## Browser

The flows exercised in the browser against `pnpm dev`:

- Home renders the six formulations, prices, and “No reviews yet”.
- Adding to the bag while signed out opens `/login?next=/`.
- Signing in as the local admin returns home. The account link points at `/account`.
- The bag shows Mindful Herbal Tea at ₹32, delivery ₹8, tax ₹0, total ₹40.
- Checkout places the order and opens the order page.
- The desk shows 1 order and ₹40 for that day, then cancel returns the tin and the order status becomes `cancelled`.

## Not covered by an automated browser suite

This feature-test pass did not click through the browser. Register, the reset email, review writing, shop sort and paging, and each admin editor were implemented and typechecked. They were not each clicked in this pass. The commerce script covers the stock and access rules those screens depend on.
