# Backend audit

Reads for the public catalog use the anon key and do not attach a user cookie. Signed-in reads and writes use the cookie client. Mutations are Server Actions, except the three JSON routes in `app/api`.

Checkout, cancel, fulfill, review, and role change are SQL functions so the stock move and the order insert commit together. The app does not trust a total sent from the browser. `place_order` recomputes it.

`pnpm test:db` passed: stock down by 3 and back, free shipping at $96, $8 delivery on a $32 tin, a second customer blocked from the order and from fulfill, anonymous order read empty.

The service-role key is only in `.env.local` and the two local scripts.
