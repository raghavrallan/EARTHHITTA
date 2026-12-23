-- Desk order search: searchable text form of orders.id (PostgREST filters cannot cast uuid columns).

alter table public.orders
  add column if not exists id_text text
  generated always as (id::text) stored;

create index if not exists orders_id_text_idx on public.orders (id_text);

comment on column public.orders.id_text is
  'Generated id::text for admin desk ilike search. Not a policy change; selects still use existing orders RLS.';
