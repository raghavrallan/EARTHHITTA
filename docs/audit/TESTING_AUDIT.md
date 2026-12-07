# Testing audit

| Check | Result |
| --- | --- |
| `pnpm exec tsc --noEmit` | Passed |
| `pnpm lint` | Passed |
| `pnpm test:db` | Passed |
| Home in the browser | Six formulations, real prices, empty reviews |
| Signed-out add to bag | Redirected to `/login?next=/` |
| Admin sign-in | Returned home. Account link is `/account` |
| Bag quote | $32 + $8 delivery + $0 tax |
| Checkout | Order page opened |
| Desk | 1 order, $40, then cancelled |
| Stock after cancel | 40 |
| Anonymous `/admin` and `/cart` | 307 to login |
| `/shop`, teas, product, journal, essay, story, ingredients, search, FAQ | HTTP 200 |

Register, password-reset mail, the review form, and the formulation, journal, SEO, and customer editors were not clicked. Their write paths are the same admin and SQL checks the order test already hit for stock and roles.
