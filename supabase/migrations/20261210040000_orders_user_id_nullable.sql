-- Make orders.user_id nullable to support ON DELETE SET NULL

-- =============================================================================
-- ORDERS: Drop NOT NULL constraint on user_id
-- =============================================================================
-- Migration 20261209200000 changed FK to ON DELETE SET NULL but left NOT NULL,
-- causing user deletion to fail when orders exist.
-- Orders with NULL user_id represent deleted users and are admin-only.

alter table public.orders alter column user_id drop not null;

comment on column public.orders.user_id is 
  'User who placed the order. NULL when user deleted (order retained for records). Admin-only when NULL.';
