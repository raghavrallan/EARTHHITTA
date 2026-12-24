-- Phase 3 Wave 3D PR 3D.2 — verified-buyer review tightening.
-- Tighten submit_review to paid non-cancelled orders only (Owner decision 6).
-- Expose verified_buyer on list_reviews. Keep delete_review hard-delete unchanged.
-- Local/CI only until owner applies on hosted.

-- submit_review: same signature; replace body only.
create or replace function public.submit_review(
  p_product uuid,
  p_rating integer,
  p_body text,
  p_location text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in to place an order';
  end if;
  if p_rating < 1 or p_rating > 5 then
    raise exception 'Choose a rating from 1 to 5';
  end if;
  if char_length(trim(p_body)) < 20 then
    raise exception 'Write at least 20 characters';
  end if;
  if not exists (
    select 1
    from public.orders o
    join public.order_items i on i.order_id = o.id
    where o.user_id = v_user
      and o.payment_status = 'paid'
      and o.status <> 'cancelled'
      and i.product_id = p_product
  ) then
    raise exception 'Complete a paid order for this formulation before reviewing it';
  end if;

  insert into public.product_reviews (product_id, user_id, rating, body, location)
  values (p_product, v_user, p_rating, trim(p_body), coalesce(trim(p_location), ''))
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.submit_review(uuid, integer, text, text) is
  'Buyer inserts one review per product. Requires a paid non-cancelled order containing the product.';

revoke all on function public.submit_review(uuid, integer, text, text) from public;
revoke all on function public.submit_review(uuid, integer, text, text) from anon;
grant execute on function public.submit_review(uuid, integer, text, text) to authenticated;

-- list_reviews: return signature adds verified_buyer — drop then create (no overloads).
drop function if exists public.list_reviews(uuid, integer);

create function public.list_reviews(p_product uuid default null, p_limit integer default 12)
returns table (
  id uuid,
  product_id uuid,
  product_name text,
  rating integer,
  body text,
  location text,
  reviewer text,
  created_at timestamptz,
  verified_buyer boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    r.id,
    r.product_id,
    p.name,
    r.rating,
    r.body,
    r.location,
    pr.full_name,
    r.created_at,
    exists (
      select 1
      from public.orders o
      join public.order_items i on i.order_id = o.id
      where o.user_id = r.user_id
        and o.payment_status = 'paid'
        and o.status <> 'cancelled'
        and i.product_id = r.product_id
    ) as verified_buyer
  from public.product_reviews r
  join public.products p on p.id = r.product_id
  join public.profiles pr on pr.id = r.user_id
  where p_product is null or r.product_id = p_product
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 12), 50));
$$;

comment on function public.list_reviews(uuid, integer) is
  'Public review list with display name and verified_buyer (paid non-cancelled order for that product).';

revoke all on function public.list_reviews(uuid, integer) from public;
grant execute on function public.list_reviews(uuid, integer) to anon, authenticated;
