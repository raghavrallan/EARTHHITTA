-- Admin audit: Complete all owner decisions
-- DO NOT APPLY TO HOSTED - for review only

-- =============================================================================
-- FUNCTION GRANTS: Revoke trigger/event functions from anon and authenticated
-- =============================================================================
-- PR #3's hardening migration already revoked anon from handle_new_user.
-- Now also revoke authenticated, since triggers don't need explicit grants.

revoke all on function public.handle_new_user() from anon;
revoke all on function public.handle_new_user() from authenticated;
revoke all on function public.protect_profile() from anon;
revoke all on function public.protect_profile() from authenticated;
revoke all on function public.enforce_cart_quantity() from anon;
revoke all on function public.enforce_cart_quantity() from authenticated;

-- Note: rls_auto_enable does not exist in this codebase
-- Note: PR #3 already revoked anon from set_customer_role, fulfill_order, delete_review

comment on function public.handle_new_user is 
  'Trigger function: creates profile row on auth.users insert. No grants needed.';
comment on function public.protect_profile is 
  'Trigger function: validates profile changes. No grants needed.';
comment on function public.enforce_cart_quantity is 
  'Trigger function: enforces cart line quantity limits. No grants needed.';

-- =============================================================================
-- BUG-003: set_customer_role - Block ALL self-role-changes AND last-admin removal
-- =============================================================================
-- Fixed: blocks changing own role at all (admin to customer OR customer to admin)
-- Fixed: blocks ANY change that would leave zero admins (not just self-demotion)

create or replace function public.set_customer_role(p_user uuid, p_role text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_current text;
  v_admins integer;
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can change a role';
  end if;
  
  if p_role not in ('customer', 'admin') then
    raise exception 'Unknown role';
  end if;
  
  -- Block any self-role-change
  if p_user = (select auth.uid()) then
    raise exception 'You cannot change your own role';
  end if;

  select role into v_current from public.profiles where id = p_user;
  if not found then
    raise exception 'Customer not found';
  end if;

  -- NEW: Block ANY change that would leave zero admins
  -- This covers: demoting the last admin, demoting the only other admin, etc.
  if v_current = 'admin' and p_role = 'customer' then
    select count(*) into v_admins from public.profiles where role = 'admin' and id <> p_user;
    if v_admins < 1 then
      raise exception 'Cannot remove the last administrator. The shop needs at least one admin.';
    end if;
  end if;

  update public.profiles set role = p_role where id = p_user;
end;
$$;

comment on function public.set_customer_role is 
  'Change a user role. Admin only. Cannot change own role. Cannot remove last admin.';

-- =============================================================================
-- ADMIN RPC GRANTS: Revoke anon from admin functions
-- =============================================================================
-- PR #3 already revoked anon from: set_customer_role, fulfill_order, delete_review, cancel_order
-- Complete the list with any missed functions

revoke all on function public.set_customer_role(uuid, text) from anon;
revoke all on function public.fulfill_order(uuid) from anon;
revoke all on function public.delete_review(uuid) from anon;

-- Note: rls_auto_enable does not exist in this codebase (verified via grep)
