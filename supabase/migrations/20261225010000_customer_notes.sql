-- Admin-only internal notes for a customer profile.
-- Separate from profiles (Owner decision 1): profiles has self-select RLS,
-- so notes must never live on that table.
-- set_customer_role is untouched.

create table public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index customer_notes_customer_created_idx
  on public.customer_notes (customer_id, created_at desc);

comment on table public.customer_notes is
  'Admin-only internal notes for a customer. Never exposed to the customer session; not a column on profiles.';

alter table public.customer_notes enable row level security;

-- Split by command (never FOR ALL) so policies do not overlap per fix_overlapping_policies.
-- Anon has no policies; customer (non-admin authenticated) fails is_admin().
create policy customer_notes_admin_select on public.customer_notes
  for select to authenticated
  using ((select public.is_admin()));

create policy customer_notes_admin_insert on public.customer_notes
  for insert to authenticated
  with check ((select public.is_admin()));

create policy customer_notes_admin_update on public.customer_notes
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy customer_notes_admin_delete on public.customer_notes
  for delete to authenticated
  using ((select public.is_admin()));

grant select, insert, update, delete on public.customer_notes to authenticated;
revoke all on public.customer_notes from anon;
