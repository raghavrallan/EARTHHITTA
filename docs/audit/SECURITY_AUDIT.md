# Security audit

Row Level Security is enabled on every shop table.

- Visitors read published products, journal posts, editorial pages, and SEO. They can insert a newsletter address.
- A customer reads and writes only their cart. They read only their orders. They cannot insert an order or a review except through the SQL functions.
- Those functions check `auth.uid()` and, for fulfill and role change, `is_admin()`.
- A customer cannot change `profiles.role`. The trigger allows that change for an admin session or the service role.
- `set_customer_role` refuses to remove the last admin or the caller’s own admin role.
- Anonymous requests to `/admin` and `/cart` redirect to login. Confirmed with HTTP 307.
- The service-role key is not prefixed with `NEXT_PUBLIC_` and is not imported by the Next.js app.

Passwords are Supabase Auth’s. Local confirmations are off so development can sign in immediately. That must change before a public host, along with real SMTP.

Reviews are limited to buyers, but the review text and the reviewer’s name are public by design. Email is not included.
