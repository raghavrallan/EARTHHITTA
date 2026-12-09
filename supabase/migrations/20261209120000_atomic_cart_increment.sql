-- Atomic cart quantity increment to prevent race conditions

create or replace function public.increment_cart_quantity(
  p_item_id uuid,
  p_add_quantity integer
)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_new_quantity integer;
  v_product_id uuid;
  v_stock integer;
  v_published boolean;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to keep a bag';
  end if;
  
  if p_add_quantity < 1 or p_add_quantity > 10 then
    raise exception 'Invalid quantity';
  end if;

  update public.cart_items
  set quantity = quantity + p_add_quantity
  where id = p_item_id
    and exists (
      select 1 from public.carts c
      where c.id = cart_id and c.user_id = (select auth.uid())
    )
  returning quantity, product_id into v_new_quantity, v_product_id;

  if not found then
    raise exception 'Cart item not found';
  end if;

  if v_new_quantity > 10 then
    raise exception 'A bag holds at most 10 of one formulation';
  end if;

  select stock, published into v_stock, v_published
  from public.products
  where id = v_product_id;

  if not found or v_published is not true then
    raise exception 'This formulation is not available';
  end if;

  if v_new_quantity > v_stock then
    raise exception 'Only % left in this batch', v_stock;
  end if;
end;
$$;

revoke all on function public.increment_cart_quantity(uuid, integer) from public;
revoke all on function public.increment_cart_quantity(uuid, integer) from anon;
revoke all on function public.increment_cart_quantity(uuid, integer) from authenticated;
grant execute on function public.increment_cart_quantity(uuid, integer) to authenticated;
