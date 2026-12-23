-- Manual / out-of-band refund notes ledger for the admin order desk.
-- Audit log only: does not call Razorpay or change payment_status.
-- Do not edit cancel_order; paid cancel remains refused.

create table public.order_refund_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  amount_paise integer not null check (amount_paise > 0),
  note text not null check (length(trim(note)) > 0),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index order_refund_notes_order_created_idx
  on public.order_refund_notes (order_id, created_at desc);

comment on table public.order_refund_notes is
  'Admin-only ledger of manual/out-of-band refunds. Append-only; does not trigger Razorpay refunds.';

alter table public.order_refund_notes enable row level security;

create policy order_refund_notes_admin_select on public.order_refund_notes
  for select to authenticated
  using ((select public.is_admin()));

create policy order_refund_notes_admin_insert on public.order_refund_notes
  for insert to authenticated
  with check ((select public.is_admin()));

-- No update or delete policies: notes are append-only.
-- Anon has no policies; customer (non-admin authenticated) fails is_admin().

grant select, insert on public.order_refund_notes to authenticated;
revoke all on public.order_refund_notes from anon;
revoke update, delete on public.order_refund_notes from authenticated;
