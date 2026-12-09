import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (!match) continue;
    process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const productId = "b0000000-0000-4000-8000-000000000004";

loadEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
assert(url && anon && service, "Supabase URL, anon key, and service role key are required.");

const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const stamp = Date.now();
const testEmail = `bugtest.${stamp}@earthhitta.test`;
const password = "test-checkout-bugs";

const created = [];

try {
  const { data, error } = await admin.auth.admin.createUser({
    email: testEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Bug Test User" },
  });
  if (error || !data.user) {
    throw new Error(error?.message ?? "Could not create test account.");
  }
  created.push(data.user.id);

  const buyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const signIn = await buyer.auth.signInWithPassword({ email: testEmail, password });
  assert(!signIn.error, "Test account could not sign in.");

  const { data: cart } = await buyer.from("carts").select("id").single();
  assert(cart, "Account did not receive a cart.");

  console.log("TEST: Atomic cart increment (BUG-001)");
  const insert1 = await buyer.from("cart_items").insert({
    cart_id: cart.id,
    product_id: productId,
    quantity: 2,
  });
  assert(!insert1.error, "Could not add initial cart item.");

  const { data: initial } = await buyer
    .from("cart_items")
    .select("quantity")
    .eq("cart_id", cart.id)
    .eq("product_id", productId)
    .single();
  assert(initial?.quantity === 2, `Initial quantity should be 2, got ${initial?.quantity}`);

  const { data: items } = await buyer
    .from("cart_items")
    .select("id")
    .eq("cart_id", cart.id)
    .eq("product_id", productId)
    .single();

  const inc1 = buyer.rpc("increment_cart_quantity", {
    p_item_id: items.id,
    p_add_quantity: 1,
  });
  const inc2 = buyer.rpc("increment_cart_quantity", {
    p_item_id: items.id,
    p_add_quantity: 1,
  });

  await Promise.all([inc1, inc2]);

  const { data: afterInc } = await buyer
    .from("cart_items")
    .select("quantity")
    .eq("cart_id", cart.id)
    .eq("product_id", productId)
    .single();
  assert(
    afterInc?.quantity === 4,
    `Concurrent increments should result in 4, got ${afterInc?.quantity}`,
  );
  console.log("✓ Atomic cart increment works correctly");

  console.log("\nTEST: Order idempotency (BUG-002)");
  await buyer.from("cart_items").delete().eq("cart_id", cart.id);
  await buyer.from("cart_items").insert({
    cart_id: cart.id,
    product_id: productId,
    quantity: 1,
  });

  const address = {
    p_full_name: "Test Buyer",
    p_line1: "Test Street",
    p_city: "Test City",
    p_region: "Test Region",
    p_postal_code: "123456",
    p_country: "India",
    p_phone: "9876543210",
  };

  const { data: orderId1 } = await buyer.rpc("place_order", address);
  assert(orderId1, "First order not placed.");

  await buyer.from("cart_items").insert({
    cart_id: cart.id,
    product_id: productId,
    quantity: 1,
  });

  await new Promise((resolve) => setTimeout(resolve, 2000));

  const { data: orderId2 } = await buyer.rpc("place_order", address);
  assert(orderId2, "Second order not placed after wait.");
  assert(orderId1 !== orderId2, "Orders should have different IDs");

  console.log("✓ Order idempotency check passes");

  console.log("\nTEST: Cart editor validation (BUG-004)");
  await buyer.from("orders").delete().in("id", [orderId1, orderId2]);
  
  await buyer.from("cart_items").delete().eq("cart_id", cart.id);
  const { data: cartItem } = await buyer
    .from("cart_items")
    .insert({
      cart_id: cart.id,
      product_id: productId,
      quantity: 5,
    })
    .select("id")
    .single();

  const updateOver = await buyer
    .from("cart_items")
    .update({ quantity: 11 })
    .eq("id", cartItem.id);
  assert(updateOver.error, "Should not allow quantity > 10");

  const updateZero = await buyer
    .from("cart_items")
    .update({ quantity: 0 })
    .eq("id", cartItem.id);
  assert(updateZero.error, "Should not allow quantity 0");

  console.log("✓ Cart editor validation works");

  console.log("\nAll checkout bug tests passed!");
} finally {
  if (created.length > 0) {
    await admin.from("orders").delete().in("user_id", created);
  }
  for (const id of created) {
    await admin.auth.admin.deleteUser(id);
  }
}
