# Project overview

Earthhitta sells small-batch Ayurvedic formulations: face oils, ubtan, hair and lip care, and herbal teas. A customer browses the catalog, keeps a bag, places an order, and reads the journal. A staff member with the admin role fulfills orders, edits the catalog, and publishes essays.

The visual source is the Stitch project `14477927101625137337`. The running app is a Next.js App Router project in this repository. Data lives in Supabase Postgres. Authentication is Supabase Auth.

Two kinds of stored content are intentional:

- The catalog, journal essays, botanicals, craft steps, and page copy are the merchant's published content. They are inserted by `supabase/seed.sql` so a new database opens as the real shop, not as an empty shell with invented orders.
- Customers, bags, orders, reviews, newsletter addresses, and dashboard numbers are never seeded. An empty table renders an empty state.

Payments are not charged. No payment provider is configured. Checkout records an order in the `placed` state and decrements stock. Staff mark it fulfilled or cancelled. That limit is recorded in the audit.
