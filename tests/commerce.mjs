import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  // CI sets local-stack keys before this runs. A value already in the environment wins
  // so a hosted .env.local cannot replace those keys.
  const envUrl = new URL("../.env.local", import.meta.url);
  try {
    const text = readFileSync(envUrl, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^([^#=]+)=(.*)$/);
      if (!match) continue;
      const key = match[1].trim();
      if (process.env[key]) continue;
      process.env[key] = match[2].trim().replace(/^"|"$/g, "");
    }
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
}

let assertions = 0;

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
  assertions += 1;
}

function resolveDbUrl() {
  if (process.env.DB_URL) {
    return process.env.DB_URL.replace(/^"|"$/g, "");
  }
  try {
    const status = execFileSync("supabase", ["status", "-o", "env"], { encoding: "utf8" });
    const match = status.match(/^DB_URL=(.*)$/m);
    if (match) {
      return match[1].trim().replace(/^"|"$/g, "").replace(/^'|'$/g, "");
    }
  } catch {
    // Fall through when supabase status is unavailable locally.
  }
  if (process.env.CI) {
    throw new Error("DB_URL is required in CI (supabase status did not provide one).");
  }
  return "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
}

function pgScalar(sql) {
  const out = execFileSync("psql", [resolveDbUrl(), "-v", "ON_ERROR_STOP=1", "-tAc", sql], {
    encoding: "utf8",
  });
  return out.trim();
}

function pgMustFail(sql, needle) {
  let failed = false;
  let message = "";
  try {
    execFileSync("psql", [resolveDbUrl(), "-v", "ON_ERROR_STOP=1", "-c", sql], {
      encoding: "utf8",
    });
  } catch (err) {
    failed = true;
    message = `${err.stderr ?? ""}${err.stdout ?? ""}${err.message ?? ""}`;
  }
  assert(failed, `Expected SQL to fail: ${sql}`);
  assert(
    message.toLowerCase().includes(String(needle).toLowerCase()),
    `Expected error containing '${needle}', saw: ${message}`,
  );
}


const productId = "b0000000-0000-4000-8000-000000000004";

loadEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
assert(url && anon && service, "Supabase URL, anon key, and service role key are required.");

const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const stamp = Date.now();
const buyerEmail = `buyer.${stamp}@earthhitta.test`;
const otherEmail = `other.${stamp}@earthhitta.test`;
const strangerEmail = `stranger.${stamp}@earthhitta.test`;
const password = "ritual-test-pass";

const { data: before } = await admin.from("products").select("stock").eq("id", productId).single();
assert(before, "Mindful Herbal Tea is missing from the catalog.");
const startingStock = before.stock;

const created = [];

try {
  for (const email of [buyerEmail, otherEmail, strangerEmail]) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: email.startsWith("buyer")
          ? "Buyer Test"
          : email.startsWith("other")
            ? "Other Test"
            : "Stranger Test",
      },
    });
    if (error || !data.user) {
      throw new Error(error?.message ?? "Could not create a test account.");
    }
    created.push(data.user.id);
  }

  const buyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const other = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const stranger = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const buyerSignIn = await buyer.auth.signInWithPassword({ email: buyerEmail, password });
  const otherSignIn = await other.auth.signInWithPassword({ email: otherEmail, password });
  const strangerSignIn = await stranger.auth.signInWithPassword({ email: strangerEmail, password });
  assert(!buyerSignIn.error && !otherSignIn.error && !strangerSignIn.error, "Test accounts could not sign in.");

  const { data: cart, error: cartError } = await buyer.from("carts").select("id").single();
  assert(!cartError && cart, "A new account did not receive a bag.");

  const inserted = await buyer.from("cart_items").insert({
    cart_id: cart.id,
    product_id: productId,
    quantity: 7,
  });
  assert(!inserted.error, inserted.error?.message ?? "Could not add to the bag.");

  const address = {
    p_full_name: "Buyer Test",
    p_line1: "12 Spice Lane",
    p_city: "Kochi",
    p_region: "Kerala",
    p_postal_code: "682001",
    p_country: "India",
    p_phone: "9000000001",
  };
  const short = await buyer.rpc("place_order", { ...address, p_phone: "12345", p_idempotency_key: `short-${Date.now()}` });
  assert(short.error, "A short phone was accepted.");
  assert(!short.data, "A short phone returned an order.");
  assert(String(short.error.message).includes("10 digits"), short.error.message);
  const { data: stockAfterShort } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterShort.stock === startingStock, `A short phone changed stock, saw ${stockAfterShort.stock}.`);

  const idempotencyKey1 = `test-${Date.now()}-${Math.random()}`;
  const { data: orderId, error: orderError } = await buyer.rpc("place_order", { ...address, p_idempotency_key: idempotencyKey1 });
  assert(!orderError && orderId, orderError?.message ?? "Order was not placed.");

  const { data: after } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(after.stock === startingStock - 7, `Stock should fall by 7, saw ${after.stock}.`);

  const { data: ownOrder } = await buyer
    .from("orders")
    .select("id, subtotal_cents, shipping_cents, tax_cents, total_cents, status, phone, payment_status")
    .eq("id", orderId)
    .single();
  assert(ownOrder?.status === "placed", "The buyer cannot read the placed order.");
  assert(ownOrder.subtotal_cents === 22400, `Seven teas should subtotal 22400 cents, saw ${ownOrder.subtotal_cents}.`);
  assert(ownOrder.shipping_cents === 0, `Orders at or above ₹75 ship free, saw ${ownOrder.shipping_cents}.`);
  assert(ownOrder.tax_cents === 0, `Tax should follow the shop setting, saw ${ownOrder.tax_cents}.`);
  assert(ownOrder.total_cents === 22400, `Total should be 22400 cents, saw ${ownOrder.total_cents}.`);
  assert(ownOrder.phone === "9000000001", `Phone should be stored on the order, saw ${ownOrder.phone}.`);
  assert(ownOrder.payment_status === "unpaid", `A new order should stay unpaid, saw ${ownOrder.payment_status}.`);

  const { data: hidden } = await other.from("orders").select("id").eq("id", orderId);
  assert((hidden ?? []).length === 0, "Another customer can read this order.");

  const forbidden = await other.rpc("fulfill_order", { p_order: orderId });
  assert(forbidden.error, "A customer was allowed to fulfill an order.");

  const { error: cancelError } = await buyer.rpc("cancel_order", { p_order: orderId });
  assert(!cancelError, cancelError?.message ?? "Cancel failed.");

  const { data: restored } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(restored.stock === startingStock, `Stock was not restored, saw ${restored.stock}.`);

  // Test minimum order value rejection
  const tooSmall = await buyer.from("cart_items").insert({
    cart_id: cart.id,
    product_id: productId,
    quantity: 1,
  });
  assert(!tooSmall.error, tooSmall.error?.message ?? "Could not add a single tin.");
  const { data: tooSmallId, error: tooSmallError } = await buyer.rpc("place_order", {
    ...address,
    p_phone: "+91 90000 00002",
    p_idempotency_key: `test-${Date.now()}-too-small`,
  });
  assert(tooSmallError, "Order below minimum should be rejected.");
  assert(String(tooSmallError.message).includes("Minimum order"), `Error should mention minimum, got: ${tooSmallError.message}`);
  assert(!tooSmallId, "Order below minimum should not return an ID.");
  
  // Test order at minimum (7 teas = 22400 paise > 19900 minimum)
  await buyer.from("cart_items").update({ quantity: 7 }).eq("cart_id", cart.id).eq("product_id", productId);
  const { data: minId, error: minError } = await buyer.rpc("place_order", {
    ...address,
    p_phone: "+91 90000 00003",
    p_idempotency_key: `test-${Date.now()}-at-min`,
  });
  assert(!minError && minId, minError?.message ?? "Order at minimum was not placed.");
  const { data: minOrder } = await buyer
    .from("orders")
    .select("subtotal_cents, shipping_cents, total_cents, phone, payment_status")
    .eq("id", minId)
    .single();
  assert(minOrder.subtotal_cents === 22400, `Seven teas should subtotal 22400, saw ${minOrder.subtotal_cents}.`);
  assert(minOrder.shipping_cents === 0, `Orders above ₹75 ship free, saw ${minOrder.shipping_cents}.`);
  assert(minOrder.total_cents === 22400, `Order total should be 22400, saw ${minOrder.total_cents}.`);
  assert(minOrder.phone === "+91 90000 00003", `Phone should be stored, saw ${minOrder.phone}.`);
  assert(minOrder.payment_status === "unpaid", `Order should stay unpaid, saw ${minOrder.payment_status}.`);
  const { error: minCancel } = await buyer.rpc("cancel_order", { p_order: minId });
  assert(!minCancel, minCancel?.message ?? "Order cancel failed.");

  const anonClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: anonOrders, error: anonError } = await anonClient.from("orders").select("id");
  assert(anonError || (anonOrders ?? []).length === 0, "Anonymous visitors can read orders.");

  // Pack columns used by admin CSV / desk search must stay admin-or-owner under RLS.
  const packSelect =
    "id, email, full_name, phone, line1, city, region, postal_code, status, payment_status, total_cents, created_at";
  const { data: anonPack, error: anonPackError } = await anonClient.from("orders").select(packSelect);
  assert(anonPackError || (anonPack ?? []).length === 0, "Anonymous visitors can read order pack columns.");
  const { data: anonShipments, error: anonShipError } = await anonClient.from("shipments").select("order_id, awb");
  assert(anonShipError || (anonShipments ?? []).length === 0, "Anonymous visitors can read shipments.");
  const { data: anonItems, error: anonItemsError } = await anonClient.from("order_items").select("order_id, name, quantity");
  assert(anonItemsError || (anonItems ?? []).length === 0, "Anonymous visitors can read order items.");

  const { data: foreignPack } = await other.from("orders").select(packSelect).eq("id", orderId);
  assert((foreignPack ?? []).length === 0, "A non-admin customer can read another customer's order pack columns.");
  const { data: foreignItems } = await other.from("order_items").select("order_id, name, quantity").eq("order_id", orderId);
  assert((foreignItems ?? []).length === 0, "A non-admin customer can read another customer's order items.");
  const { data: customerShipments, error: customerShipError } = await buyer.from("shipments").select("order_id, awb");
  assert(customerShipError || (customerShipments ?? []).length === 0, "A non-admin customer can read shipments.");

  // Test: Idempotency - same key returns same order
  await buyer.from("cart_items").insert({ cart_id: cart.id, product_id: productId, quantity: 7 });
  const idempotencyKey = `test-${Date.now()}-${Math.random()}`;
  const { data: firstOrder, error: firstError } = await buyer.rpc("place_order", {
    ...address,
    p_phone: "9000000004",
    p_idempotency_key: idempotencyKey,
  });
  assert(!firstError && firstOrder, firstError?.message ?? "First idempotent order failed.");
  
  // Add same items again and retry with same key
  await buyer.from("cart_items").insert({ cart_id: cart.id, product_id: productId, quantity: 7 });
  const { data: retryOrder, error: retryError } = await buyer.rpc("place_order", {
    ...address,
    p_phone: "9000000005",
    p_idempotency_key: idempotencyKey,
  });
  assert(!retryError && retryOrder, retryError?.message ?? "Retry with same key failed.");
  assert(retryOrder === firstOrder, `Idempotency key should return same order, got ${retryOrder} vs ${firstOrder}.`);
  
  // Cart should still have items (not consumed by idempotent retry)
  const { data: cartAfterRetry } = await buyer.from("cart_items").select("quantity").eq("cart_id", cart.id);
  assert(cartAfterRetry.length > 0, "Cart should not be emptied by idempotent retry.");
  
  // Clean up for next test
  await buyer.rpc("cancel_order", { p_order: firstOrder });
  await buyer.from("cart_items").delete().eq("cart_id", cart.id);

  // Test: Order expiry (create expired order and verify stock restoration)
  await buyer.from("cart_items").insert({ cart_id: cart.id, product_id: productId, quantity: 7 });
  const { data: expiryOrderId } = await buyer.rpc("place_order", {
    ...address,
    p_phone: "9000000006",
    p_idempotency_key: `expiry-${Date.now()}`,
  });
  assert(expiryOrderId, "Expiry test order was not placed.");
  
  // Manually expire the order (simulate 30+ minutes passing)
  await admin.from("orders")
    .update({ created_at: new Date(Date.now() - 31 * 60 * 1000).toISOString() })
    .eq("id", expiryOrderId);
  
  const { data: stockBeforeExpiry } = await admin.from("products").select("stock").eq("id", productId).single();
  
  // Run expire_stale_orders
  const { data: expiredCount, error: expireError } = await admin.rpc("expire_stale_orders");
  assert(!expireError, expireError?.message ?? "expire_stale_orders failed.");
  assert(expiredCount?.[0]?.expired_count >= 1, `Expected at least 1 expired order, got ${expiredCount?.[0]?.expired_count}.`);
  
  const { data: expiredOrder } = await buyer.from("orders").select("status").eq("id", expiryOrderId).single();
  assert(expiredOrder?.status === "expired", `Order should be expired, got ${expiredOrder?.status}.`);
  
  const { data: stockAfterExpiry } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterExpiry.stock === stockBeforeExpiry.stock + 7, `Stock should increase by 7 after expiry, was ${stockBeforeExpiry.stock}, now ${stockAfterExpiry.stock}.`);

  // Second expire run is a no-op for this order (stock and status unchanged).
  const { data: expiredCountAgain, error: expireAgainError } = await admin.rpc("expire_stale_orders");
  assert(!expireAgainError, expireAgainError?.message ?? "Second expire_stale_orders failed.");
  const { data: expiredOrderAgain } = await buyer.from("orders").select("status").eq("id", expiryOrderId).single();
  assert(expiredOrderAgain?.status === "expired", `Order should stay expired, got ${expiredOrderAgain?.status}.`);
  const { data: stockAfterSecondExpiry } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterSecondExpiry.stock === stockAfterExpiry.stock,
    `Second expire run changed stock from ${stockAfterExpiry.stock} to ${stockAfterSecondExpiry.stock}.`,
  );
  void expiredCountAgain;

  // Test: Rate limiting (5 orders per 10 minutes)
  await buyer.from("cart_items").delete().eq("cart_id", cart.id);
  
  // Clear any existing rate limit entries for this test user
  const { data: { user: buyerUser } } = await buyer.auth.getUser();
  if (buyerUser) {
    await admin.from("order_attempts").delete().eq("user_id", buyerUser.id);
  }
  
  const rateLimitKeys = [];
  for (let i = 0; i < 5; i++) {
    await buyer.from("cart_items").insert({ cart_id: cart.id, product_id: productId, quantity: 7 });
    const key = `rate-${Date.now()}-${i}`;
    rateLimitKeys.push(key);
    const { error } = await buyer.rpc("place_order", {
      ...address,
      p_phone: `91${100000000 + i}`,  // 10 digits: 91 + 9 more
      p_idempotency_key: key,
    });
    assert(!error, `Rate limit order ${i + 1}/5 failed: ${error?.message}`);
  }
  
  // 6th attempt should be blocked
  await buyer.from("cart_items").insert({ cart_id: cart.id, product_id: productId, quantity: 7 });
  const { error: rateLimitError } = await buyer.rpc("place_order", {
    ...address,
    p_phone: "9100000099",
    p_idempotency_key: `rate-${Date.now()}-blocked`,
  });
  assert(rateLimitError, "6th order attempt should be rate-limited.");
  assert(String(rateLimitError.message).includes("Too many"), `Rate limit message should mention "Too many", got: ${rateLimitError.message}`);
  
  // Clean up rate limit test orders
  for (const key of rateLimitKeys) {
    const { data: orderId } = await buyer.from("orders").select("id").eq("idempotency_key", key).maybeSingle();
    if (orderId) {
      await admin.from("orders").update({ status: "cancelled" }).eq("id", orderId.id);
    }
  }

  const probeId = "b9999999-9999-4999-8999-999999999999";
  const collectionId = "a0000000-0000-4000-8000-000000000001";
  const productRow = {
    collection_id: collectionId,
    ritual: "teas",
    latin: "Camellia sinensis",
    badge: "RLS probe",
    badge_tone: "primary",
    summary: "Row used only by the commerce RLS checks.",
    description: "Row used only by the commerce RLS checks.",
    image_url: "https://example.com/rls-probe.png",
    image_alt: "RLS probe",
    published: false,
    weight_grams: 50,
  };

  const { data: stockBeforeWrite } = await admin.from("products").select("stock").eq("id", productId).single();
  const customerWrite = await buyer.from("products").insert({
    ...productRow,
    id: "b9999999-9999-4999-8999-999999999998",
    name: "Hacked Product",
    slug: "hacked-product",
    price_cents: 100,
    stock: 10,
  });
  assert(customerWrite.error, "Customer should not be able to insert products.");
  const { data: hacked } = await admin.from("products").select("id").eq("slug", "hacked-product");
  assert((hacked ?? []).length === 0, "Customer insert created a product.");

  const customerUpdate = await buyer.from("products").update({ stock: 999 }).eq("id", productId).select("id");
  assert((customerUpdate.data ?? []).length === 0, "Customer update returned a product row.");
  const { data: stockAfterUpdate } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterUpdate.stock === stockBeforeWrite.stock, "Customer update changed stock.");

  const customerDelete = await buyer.from("products").delete().eq("id", productId).select("id");
  assert((customerDelete.data ?? []).length === 0, "Customer delete returned a product row.");
  const { data: stillThere } = await admin.from("products").select("id").eq("id", productId).maybeSingle();
  assert(stillThere?.id === productId, "Customer delete removed a product.");

  const { error: promoteError } = await admin.from("profiles").update({ role: "admin" }).eq("id", created[1]);
  assert(!promoteError, promoteError?.message ?? "Could not grant the desk role.");
  const { data: roleRow, error: roleReadError } = await admin.from("profiles").select("role").eq("id", created[1]).single();
  assert(!roleReadError && roleRow?.role === "admin", roleReadError?.message ?? "Desk role was not stored.");

  // Refresh the desk session so is_admin() sees the new role for CSV/search RLS reads.
  await other.auth.signOut();
  const adminSignIn = await other.auth.signInWithPassword({ email: otherEmail, password });
  assert(!adminSignIn.error, adminSignIn.error?.message ?? "Desk account could not sign in after promote.");

  // Earlier rate-limit orders leave stock too low for another bag of 7; top up for the pack RLS check.
  const { error: stockTopUpError } = await admin.from("products").update({ stock: startingStock + 20 }).eq("id", productId);
  assert(!stockTopUpError, stockTopUpError?.message ?? "Could not restore stock for the pack RLS order.");

  await buyer.from("cart_items").delete().eq("cart_id", cart.id);
  const packCart = await buyer.from("cart_items").insert({ cart_id: cart.id, product_id: productId, quantity: 7 });
  assert(!packCart.error, packCart.error?.message ?? "Could not refill the bag for the pack RLS order.");
  if (buyerUser) {
    await admin.from("order_attempts").delete().eq("user_id", buyerUser.id);
  }
  const { data: packOrderId, error: packOrderError } = await buyer.rpc("place_order", {
    ...address,
    p_phone: "9000000010",
    p_idempotency_key: `pack-rls-${Date.now()}`,
  });
  assert(!packOrderError && packOrderId, packOrderError?.message ?? "Pack RLS order was not placed.");

  const { data: adminSeesOrder, error: adminOrderError } = await other
    .from("orders")
    .select(packSelect)
    .eq("id", packOrderId)
    .maybeSingle();
  assert(!adminOrderError && adminSeesOrder?.id === packOrderId, adminOrderError?.message ?? "Admin cannot read another customer's order for CSV.");
  assert(adminSeesOrder.email, "Admin search/CSV path missed email on the order row.");
  assert(adminSeesOrder.city, "Admin list/CSV read missed city.");
  assert(adminSeesOrder.phone === "9000000010" || adminSeesOrder.phone, "Admin list/CSV read missed phone.");

  const { data: adminSeesItems, error: adminItemsError } = await other
    .from("order_items")
    .select("order_id, name, quantity")
    .eq("order_id", packOrderId);
  assert(!adminItemsError && (adminSeesItems ?? []).length > 0, adminItemsError?.message ?? "Admin cannot read order items for CSV.");

  const { error: adminShipError } = await other.from("shipments").select("order_id, awb").limit(1);
  assert(!adminShipError, adminShipError?.message ?? "Admin cannot read shipments for CSV airway bill.");

  // Phase 3 PR 3A.3: order_refund_notes is admin select/insert only and append-only.
  const refundNotePaise = 3200;
  const refundNoteText = "Out-of-band bank transfer recorded after late capture.";
  const { data: adminRefundNote, error: adminRefundInsertError } = await other
    .from("order_refund_notes")
    .insert({
      order_id: packOrderId,
      amount_paise: refundNotePaise,
      note: refundNoteText,
      created_by: created[1],
    })
    .select("id, order_id, amount_paise, note, created_by")
    .single();
  assert(
    !adminRefundInsertError && adminRefundNote?.id,
    adminRefundInsertError?.message ?? "Admin could not insert a refund note.",
  );
  assert(adminRefundNote.order_id === packOrderId, "Admin refund note stored the wrong order.");
  assert(adminRefundNote.amount_paise === refundNotePaise, `Admin refund note stored ${adminRefundNote.amount_paise} paise.`);
  assert(adminRefundNote.note === refundNoteText, "Admin refund note stored the wrong note.");
  const { data: adminRefundNotes, error: adminRefundSelectError } = await other
    .from("order_refund_notes")
    .select("id, order_id, amount_paise, note")
    .eq("order_id", packOrderId);
  assert(
    !adminRefundSelectError && (adminRefundNotes ?? []).some((row) => row.id === adminRefundNote.id),
    adminRefundSelectError?.message ?? "Admin could not select refund notes.",
  );

  const { data: anonRefundNotes, error: anonRefundSelectError } = await anonClient
    .from("order_refund_notes")
    .select("id, note");
  assert(
    anonRefundSelectError || (anonRefundNotes ?? []).length === 0,
    "Anonymous visitors can read refund notes.",
  );
  const anonRefundInsert = await anonClient.from("order_refund_notes").insert({
    order_id: packOrderId,
    amount_paise: refundNotePaise,
    note: "Anonymous refund note must be refused.",
  });
  assert(anonRefundInsert.error, "Anonymous visitors can insert refund notes.");

  const { data: buyerRefundNotes, error: buyerRefundSelectError } = await buyer
    .from("order_refund_notes")
    .select("id, note")
    .eq("order_id", packOrderId);
  assert(
    buyerRefundSelectError || (buyerRefundNotes ?? []).length === 0,
    "A non-admin customer can read refund notes.",
  );
  const buyerRefundInsert = await buyer.from("order_refund_notes").insert({
    order_id: packOrderId,
    amount_paise: refundNotePaise,
    note: "Customer refund note must be refused.",
    created_by: created[0],
  });
  assert(buyerRefundInsert.error, "A non-admin customer can insert refund notes.");
  const { data: notesAfterBuyerInsert } = await admin
    .from("order_refund_notes")
    .select("id")
    .eq("order_id", packOrderId);
  assert(
    (notesAfterBuyerInsert ?? []).length === 1 && notesAfterBuyerInsert[0].id === adminRefundNote.id,
    "A denied customer insert created a refund note.",
  );

  const adminRefundUpdate = await other
    .from("order_refund_notes")
    .update({ note: "Tampered refund note." })
    .eq("id", adminRefundNote.id)
    .select("id");
  assert(
    adminRefundUpdate.error || (adminRefundUpdate.data ?? []).length === 0,
    "Admin update of a refund note should be denied.",
  );
  const { data: noteAfterUpdate } = await admin
    .from("order_refund_notes")
    .select("note")
    .eq("id", adminRefundNote.id)
    .single();
  assert(noteAfterUpdate?.note === refundNoteText, "Admin update changed a refund note.");

  const adminRefundDelete = await other.from("order_refund_notes").delete().eq("id", adminRefundNote.id).select("id");
  assert(
    adminRefundDelete.error || (adminRefundDelete.data ?? []).length === 0,
    "Admin delete of a refund note should be denied.",
  );
  const { data: noteAfterDelete } = await admin
    .from("order_refund_notes")
    .select("id")
    .eq("id", adminRefundNote.id)
    .maybeSingle();
  assert(noteAfterDelete?.id === adminRefundNote.id, "Admin delete removed a refund note.");

  const { data: ownPack } = await buyer.from("orders").select(packSelect).eq("id", packOrderId).maybeSingle();
  assert(ownPack?.id === packOrderId, "Owner lost read access to their own order.");
  const { data: otherUsersOrders } = await buyer.from("orders").select(packSelect).neq("user_id", created[0]);
  assert((otherUsersOrders ?? []).length === 0, "Non-admin can list other customers' orders with pack columns.");

  await buyer.rpc("cancel_order", { p_order: packOrderId });

  const adminWrite = await other.from("products").insert({
    ...productRow,
    id: probeId,
    name: "Admin Test Product",
    slug: "admin-test-product",
    price_cents: 100,
    stock: 10,
  });
  assert(!adminWrite.error, `Admin should be able to insert products: ${adminWrite.error?.message}`);

  // Anonymous catalog must not see unpublished products (RLS on published; public anon key only).
  const anonCatalog = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: anonUnpublished, error: anonUnpublishedError } = await anonCatalog
    .from("products")
    .select("id, slug")
    .eq("id", probeId);
  assert(!anonUnpublishedError, anonUnpublishedError?.message ?? "Anonymous product select failed.");
  assert((anonUnpublished ?? []).length === 0, "Anonymous visitors can read unpublished products.");

  // v2.0.3 item 3: admin → guest unpublished leak proof on seeded draft fixtures.
  // Admin JWT (is_admin) can SELECT unpublished product + journal; anon gets empty.
  // After the admin session reads, a second anon client with the same published=true
  // / active=true filters the cached public readers use must still omit the drafts.
  // This block does not invoke createPublicClient or Next "use cache"; cache isolation
  // is the static guard in tests/features/public-catalog-cache.test.ts.
  const draftProductSlug = "cache-leak-proof-draft-oil";
  const draftJournalSlug = "cache-leak-proof-draft-essay";
  const { data: adminDraftProduct, error: adminDraftProductError } = await other
    .from("products")
    .select("id, slug, published, name")
    .eq("slug", draftProductSlug);
  assert(!adminDraftProductError, adminDraftProductError?.message ?? "Admin draft product select failed.");
  assert(
    (adminDraftProduct ?? []).length === 1 && adminDraftProduct[0]?.published === false,
    "Admin JWT must see cache-leak-proof-draft-oil via is_admin().",
  );
  const { data: adminDraftJournal, error: adminDraftJournalError } = await other
    .from("journal_posts")
    .select("slug, published, title")
    .eq("slug", draftJournalSlug);
  assert(!adminDraftJournalError, adminDraftJournalError?.message ?? "Admin draft journal select failed.");
  assert(
    (adminDraftJournal ?? []).length === 1 && adminDraftJournal[0]?.published === false,
    "Admin JWT must see cache-leak-proof-draft-essay via is_admin().",
  );

  const { data: anonDraftProduct, error: anonDraftProductError } = await anonCatalog
    .from("products")
    .select("id, slug")
    .eq("slug", draftProductSlug);
  assert(!anonDraftProductError, anonDraftProductError?.message ?? "Anon draft product select failed.");
  assert((anonDraftProduct ?? []).length === 0, "Anon JWT must not see cache-leak-proof-draft-oil.");

  const { data: anonDraftJournal, error: anonDraftJournalError } = await anonCatalog
    .from("journal_posts")
    .select("slug")
    .eq("slug", draftJournalSlug);
  assert(!anonDraftJournalError, anonDraftJournalError?.message ?? "Anon draft journal select failed.");
  assert((anonDraftJournal ?? []).length === 0, "Anon JWT must not see cache-leak-proof-draft-essay.");

  // Anon client + published=true / active=true filters (same predicates cached public readers apply).
  const publicCacheProducts = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: cachedProducts, error: cachedProductsError } = await publicCacheProducts
    .from("products")
    .select("id, slug, name, stock")
    .eq("published", true)
    .order("sort_order");
  assert(!cachedProductsError, cachedProductsError?.message ?? "Anon published product list failed.");
  assert(
    !(cachedProducts ?? []).some((row) => row.slug === draftProductSlug),
    "Anon published=true product list must omit cache-leak-proof-draft-oil after admin session.",
  );
  assert(
    !(cachedProducts ?? []).some((row) => String(row.name ?? "").includes("CACHE LEAK PROOF")),
    "Anon published=true product list must omit draft leak-proof names.",
  );

  const { data: cachedJournal, error: cachedJournalError } = await publicCacheProducts
    .from("journal_posts")
    .select("slug, title")
    .eq("published", true)
    .order("published_at", { ascending: false });
  assert(!cachedJournalError, cachedJournalError?.message ?? "Anon published journal list failed.");
  assert(
    !(cachedJournal ?? []).some((row) => row.slug === draftJournalSlug),
    "Anon published=true journal list must omit cache-leak-proof-draft-essay after admin session.",
  );
  assert(
    !(cachedJournal ?? []).some((row) => String(row.title ?? "").includes("CACHE LEAK PROOF")),
    "Anon published=true journal list must omit draft leak-proof titles.",
  );

  const { data: cachedVariants, error: cachedVariantsError } = await publicCacheProducts
    .from("product_variants")
    .select("id, label, active, product_id")
    .eq("active", true);
  assert(!cachedVariantsError, cachedVariantsError?.message ?? "Anon active variants failed.");
  assert(
    (cachedVariants ?? []).every((row) => row.active === true),
    "Anon active=true variant path must only return active variants.",
  );

  const adminUpdate = await other.from("products").update({ stock: 15 }).eq("id", probeId);
  assert(!adminUpdate.error, `Admin should be able to update products: ${adminUpdate.error?.message}`);
  const { data: updatedProbe } = await admin.from("products").select("stock").eq("id", probeId).single();
  assert(updatedProbe?.stock === 15, `Admin update did not change stock, saw ${updatedProbe?.stock}.`);

  const adminDelete = await other.from("products").delete().eq("id", probeId);
  assert(!adminDelete.error, `Admin should be able to delete products: ${adminDelete.error?.message}`);
  const { data: deletedProbe } = await admin.from("products").select("id").eq("id", probeId).maybeSingle();
  assert(!deletedProbe, "Admin delete left the probe in place.");

  const teaId = "a0000000-0000-4000-8000-000000000001";
  const { data: publicCollections, error: publicCollectionsError } = await anonCatalog
    .from("collections")
    .select("id, name, headline")
    .eq("id", teaId)
    .maybeSingle();
  assert(!publicCollectionsError && publicCollections, publicCollectionsError?.message ?? "Anon cannot read collections.");
  assert(
    publicCollections.headline === "A Gentle Ritual in Every Sip.",
    `Seeded tea headline missing, saw ${publicCollections.headline}.`,
  );

  const { data: publicPosts, error: publicPostsError } = await anonCatalog
    .from("journal_posts")
    .select("slug, author")
    .eq("slug", "slowing-down")
    .maybeSingle();
  assert(!publicPostsError && publicPosts, publicPostsError?.message ?? "Anon cannot read journal posts.");
  assert(
    publicPosts.author === "Vaidya Rameshwar Shastri",
    `Seeded journal author missing, saw ${publicPosts.author}.`,
  );

  const anonCollectionWrite = await anonCatalog
    .from("collections")
    .update({ headline: "Anon rewrite" })
    .eq("id", teaId)
    .select("id");
  assert((anonCollectionWrite.data ?? []).length === 0, "Anon update returned a collection row.");
  const { data: teaAfterAnon } = await admin.from("collections").select("headline").eq("id", teaId).single();
  assert(
    teaAfterAnon?.headline === "A Gentle Ritual in Every Sip.",
    "Anon update changed a collection headline.",
  );

  const anonJournalWrite = await anonCatalog
    .from("journal_posts")
    .update({ author: "Anon rewrite" })
    .eq("slug", "slowing-down")
    .select("id");
  assert((anonJournalWrite.data ?? []).length === 0, "Anon update returned a journal row.");
  const { data: essayAfterAnon } = await admin.from("journal_posts").select("author").eq("slug", "slowing-down").single();
  assert(
    essayAfterAnon?.author === "Vaidya Rameshwar Shastri",
    "Anon update changed a journal author.",
  );

  const adminCollectionUpdate = await other
    .from("collections")
    .update({ headline: "Admin collection headline" })
    .eq("id", teaId);
  assert(!adminCollectionUpdate.error, `Admin should update collections: ${adminCollectionUpdate.error?.message}`);
  const { data: teaAfterAdmin } = await admin.from("collections").select("headline").eq("id", teaId).single();
  assert(
    teaAfterAdmin?.headline === "Admin collection headline",
    `Admin collection update failed, saw ${teaAfterAdmin?.headline}.`,
  );
  await admin.from("collections").update({ headline: "A Gentle Ritual in Every Sip." }).eq("id", teaId);

  const adminJournalUpdate = await other
    .from("journal_posts")
    .update({ author: "Admin Essay Author" })
    .eq("slug", "slowing-down");
  assert(!adminJournalUpdate.error, `Admin should update journal posts: ${adminJournalUpdate.error?.message}`);
  const { data: essayAfterAdmin } = await admin.from("journal_posts").select("author").eq("slug", "slowing-down").single();
  assert(
    essayAfterAdmin?.author === "Admin Essay Author",
    `Admin journal update failed, saw ${essayAfterAdmin?.author}.`,
  );
  await admin.from("journal_posts").update({ author: "Vaidya Rameshwar Shastri" }).eq("slug", "slowing-down");

  // Botanicals: anon read, anon cannot write, admin can write. Reuse anonCatalog so this block
  // does not redeclare guest if a later shop-on-supabase check needs an anon client.
  const { data: botanicalRows, error: botanicalReadError } = await anonCatalog
    .from("botanicals")
    .select("id, name, sort_order")
    .order("sort_order");
  assert(!botanicalReadError, botanicalReadError?.message ?? "Anon could not read botanicals.");
  assert((botanicalRows ?? []).length >= 6, `Expected at least 6 seeded botanicals, saw ${(botanicalRows ?? []).length}.`);
  assert(
    (botanicalRows ?? []).some((row) => row.name === "Amla"),
    "Seeded Amla botanical is missing for anon readers.",
  );

  const guestInsert = await anonCatalog.from("botanicals").insert({
    origin: "Probe Hills",
    name: "RLS Botanical Probe",
    latin: "Probea rls",
    body: "Should be rejected for anonymous writers.",
    icon: "spa",
    sort_order: 999,
  });
  assert(guestInsert.error, "Anonymous visitors should not insert botanicals.");

  const botanicalProbe = {
    origin: "Admin Hills",
    name: "Admin Botanical Probe",
    latin: "Admina botanica",
    body: "Admin write probe for botanicals RLS.",
    icon: "forest",
    sort_order: 998,
  };
  const { data: adminBotanical, error: adminBotanicalInsertError } = await other
    .from("botanicals")
    .insert(botanicalProbe)
    .select("id")
    .single();
  assert(!adminBotanicalInsertError && adminBotanical?.id, adminBotanicalInsertError?.message ?? "Admin could not insert a botanical.");

  const adminBotanicalUpdate = await other
    .from("botanicals")
    .update({ body: "Admin updated botanical probe." })
    .eq("id", adminBotanical.id);
  assert(!adminBotanicalUpdate.error, `Admin should be able to update botanicals: ${adminBotanicalUpdate.error?.message}`);

  const adminBotanicalDelete = await other.from("botanicals").delete().eq("id", adminBotanical.id);
  assert(!adminBotanicalDelete.error, `Admin should be able to delete botanicals: ${adminBotanicalDelete.error?.message}`);
  const { data: deletedBotanical } = await admin.from("botanicals").select("id").eq("id", adminBotanical.id).maybeSingle();
  assert(!deletedBotanical, "Admin delete left the botanical probe in place.");

  // Craft steps: anon read, anon / non-admin cannot write, admin can CRUD.
  const { data: craftRows, error: craftReadError } = await anonCatalog
    .from("craft_steps")
    .select("id, title, sort_order")
    .order("sort_order");
  assert(!craftReadError, craftReadError?.message ?? "Anon could not read craft_steps.");
  assert((craftRows ?? []).length >= 1, `Expected at least 1 seeded craft step, saw ${(craftRows ?? []).length}.`);

  const guestCraftInsert = await anonCatalog.from("craft_steps").insert({
    step_number: "99",
    title: "RLS Craft Probe",
    body: "Should be rejected for anonymous writers.",
    icon: "spa",
    label: "Probe",
    sort_order: 999,
  });
  assert(guestCraftInsert.error, "Anonymous visitors should not insert craft_steps.");

  const customerCraftInsert = await buyer.from("craft_steps").insert({
    step_number: "98",
    title: "Customer Craft Probe",
    body: "Should be rejected for non-admin customers.",
    icon: "spa",
    label: "Probe",
    sort_order: 998,
  });
  assert(customerCraftInsert.error, "Non-admin customers should not insert craft_steps.");

  const craftProbe = {
    step_number: "97",
    title: "Admin Craft Probe",
    body: "Admin write probe for craft_steps RLS.",
    icon: "forest",
    label: "Admin",
    sort_order: 997,
  };
  const { data: adminCraft, error: adminCraftInsertError } = await other
    .from("craft_steps")
    .insert(craftProbe)
    .select("id")
    .single();
  assert(!adminCraftInsertError && adminCraft?.id, adminCraftInsertError?.message ?? "Admin could not insert a craft step.");

  const adminCraftUpdate = await other
    .from("craft_steps")
    .update({ body: "Admin updated craft probe." })
    .eq("id", adminCraft.id);
  assert(!adminCraftUpdate.error, `Admin should be able to update craft_steps: ${adminCraftUpdate.error?.message}`);

  const adminCraftDelete = await other.from("craft_steps").delete().eq("id", adminCraft.id);
  assert(!adminCraftDelete.error, `Admin should be able to delete craft_steps: ${adminCraftDelete.error?.message}`);
  const { data: deletedCraft } = await admin.from("craft_steps").select("id").eq("id", adminCraft.id).maybeSingle();
  assert(!deletedCraft, "Admin delete left the craft_steps probe in place.");

  // Editorial pages: anon read (covered below for ingredients), anon / non-admin cannot write, admin can CRUD.
  const guestEditorialInsert = await anonCatalog.from("editorial_pages").insert({
    slug: "rls-editorial-probe",
    kicker: "Probe",
    title: "RLS Editorial Probe",
    subtitle: "",
    body: "Should be rejected for anonymous writers.",
    image_url: null,
    image_alt: "",
    extra: {},
  });
  assert(guestEditorialInsert.error, "Anonymous visitors should not insert editorial_pages.");

  const customerEditorialInsert = await buyer.from("editorial_pages").insert({
    slug: "customer-editorial-probe",
    kicker: "Probe",
    title: "Customer Editorial Probe",
    subtitle: "",
    body: "Should be rejected for non-admin customers.",
    image_url: null,
    image_alt: "",
    extra: {},
  });
  assert(customerEditorialInsert.error, "Non-admin customers should not insert editorial_pages.");

  const editorialProbe = {
    slug: "admin-editorial-probe",
    kicker: "Admin",
    title: "Admin Editorial Probe",
    subtitle: "RLS",
    body: "Admin write probe for editorial_pages RLS.",
    image_url: null,
    image_alt: "",
    extra: { probe: true },
  };
  const { data: adminEditorial, error: adminEditorialInsertError } = await other
    .from("editorial_pages")
    .insert(editorialProbe)
    .select("slug")
    .single();
  assert(
    !adminEditorialInsertError && adminEditorial?.slug === "admin-editorial-probe",
    adminEditorialInsertError?.message ?? "Admin could not insert an editorial page.",
  );

  const adminEditorialUpdate = await other
    .from("editorial_pages")
    .update({ body: "Admin updated editorial probe." })
    .eq("slug", "admin-editorial-probe");
  assert(
    !adminEditorialUpdate.error,
    `Admin should be able to update editorial_pages: ${adminEditorialUpdate.error?.message}`,
  );

  const adminEditorialDelete = await other.from("editorial_pages").delete().eq("slug", "admin-editorial-probe");
  assert(
    !adminEditorialDelete.error,
    `Admin should be able to delete editorial_pages: ${adminEditorialDelete.error?.message}`,
  );
  const { data: deletedEditorial } = await admin
    .from("editorial_pages")
    .select("slug")
    .eq("slug", "admin-editorial-probe")
    .maybeSingle();
  assert(!deletedEditorial, "Admin delete left the editorial_pages probe in place.");

  const { data: settingsRow, error: settingsReadError } = await anonCatalog
    .from("store_settings")
    .select("announcement, minimum_order_cents")
    .eq("id", 1)
    .single();
  assert(!settingsReadError && settingsRow, settingsReadError?.message ?? "Anon could not read store settings.");
  assert(
    settingsRow.minimum_order_cents >= 0,
    "minimum_order_cents should be present for announcement rendering.",
  );
  assert(
    !String(settingsRow.announcement).includes("₹75"),
    "Announcement must not promise a complimentary sample over ₹75 when checkout minimum is higher.",
  );
  assert(
    String(settingsRow.announcement).includes("{{minimum_order}}") ||
      !/\bover\s*₹?\s*\d/i.test(String(settingsRow.announcement)),
    "Announcement with a threshold should use {{minimum_order}} or omit a hardcoded amount.",
  );

  const { data: ingredientsPage, error: ingredientsError } = await anonCatalog
    .from("editorial_pages")
    .select("title")
    .eq("slug", "ingredients")
    .single();
  assert(!ingredientsError && ingredientsPage, ingredientsError?.message ?? "Anon could not read ingredients editorial.");
  assert(
    String(ingredientsPage.title).includes("Living Pharmacopoeia"),
    `Ingredients title should match the Stitch Living Pharmacopoeia copy, saw "${ingredientsPage.title}".`,
  );

  const { data: homePosts, error: homePostsError } = await anonCatalog
    .from("journal_posts")
    .select("slug")
    .eq("published", true)
    .order("published_at", { ascending: false })
    .limit(3);
  assert(!homePostsError && homePosts, homePostsError?.message ?? "Anon could not read journal posts.");
  const homeSlugs = (homePosts ?? []).map((row) => row.slug).join(",");
  assert(
    homeSlugs === "slow-evening-tea,micro-batches,abhyanga",
    `Home teasers should lead with the three Stitch flagship essays, saw "${homeSlugs}".`,
  );

  const visitor = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const seededProductId = "b0000000-0000-4000-8000-000000000001";
  const { data: publicImages, error: publicImagesError } = await visitor
    .from("product_images")
    .select("id, url, alt, sort_order")
    .eq("product_id", seededProductId);
  assert(!publicImagesError, `Anon should read product_images: ${publicImagesError?.message}`);
  assert((publicImages ?? []).length >= 1, "Seeded product_images were not readable anonymously.");

  const { data: publicVariants, error: publicVariantsError } = await visitor
    .from("product_variants")
    .select("id, label, price_cents, sku, active")
    .eq("product_id", seededProductId);
  assert(!publicVariantsError, `Anon should read product_variants: ${publicVariantsError?.message}`);
  assert((publicVariants ?? []).length >= 1, "Seeded product_variants were not readable anonymously.");

  const { data: pdpFields, error: pdpFieldsError } = await visitor
    .from("products")
    .select("ritual_steps, results_panel")
    .eq("id", seededProductId)
    .single();
  assert(!pdpFieldsError, `Anon should read PDP jsonb fields: ${pdpFieldsError?.message}`);
  assert(pdpFields?.ritual_steps?.steps?.length >= 1, "Seeded ritual_steps missing for Kumkumadi.");
  assert(pdpFields?.results_panel?.stats?.length >= 1, "Seeded results_panel missing for Kumkumadi.");

  const anonImageWrite = await visitor.from("product_images").insert({
    product_id: seededProductId,
    url: "https://lh3.googleusercontent.com/rls-anon.png",
    alt: "Anon probe",
    sort_order: 99,
  });
  assert(anonImageWrite.error, "Anon should not insert product_images.");

  const anonVariantWrite = await visitor.from("product_variants").insert({
    product_id: seededProductId,
    label: "Anon size",
    price_cents: 100,
    sku: "ANON-HACK",
    sort_order: 99,
    active: true,
  });
  assert(anonVariantWrite.error, "Anon should not insert product_variants.");

  const customerImageWrite = await buyer.from("product_images").insert({
    product_id: seededProductId,
    url: "https://lh3.googleusercontent.com/rls-customer.png",
    alt: "Customer probe",
    sort_order: 98,
  });
  assert(customerImageWrite.error, "Customer should not insert product_images.");

  const customerVariantWrite = await buyer.from("product_variants").insert({
    product_id: seededProductId,
    label: "Customer size",
    price_cents: 100,
    sku: "CUST-HACK",
    sort_order: 98,
    active: true,
  });
  assert(customerVariantWrite.error, "Customer should not insert product_variants.");

  const adminImageId = "c9999999-9999-4999-8999-999999999999";
  const adminVariantId = "d9999999-9999-4999-8999-999999999999";
  const adminImageWrite = await other.from("product_images").insert({
    id: adminImageId,
    product_id: seededProductId,
    url: "https://lh3.googleusercontent.com/rls-admin.png",
    alt: "Admin probe image",
    sort_order: 97,
  });
  assert(!adminImageWrite.error, `Admin should insert product_images: ${adminImageWrite.error?.message}`);

  const adminVariantWrite = await other.from("product_variants").insert({
    id: adminVariantId,
    product_id: seededProductId,
    label: "Admin probe size",
    price_cents: 1500,
    sku: "ADMIN-PROBE",
    sort_order: 97,
    active: true,
  });
  assert(!adminVariantWrite.error, `Admin should insert product_variants: ${adminVariantWrite.error?.message}`);

  const adminImageUpdate = await other
    .from("product_images")
    .update({ alt: "Admin probe image updated" })
    .eq("id", adminImageId);
  assert(!adminImageUpdate.error, `Admin should update product_images: ${adminImageUpdate.error?.message}`);

  const adminVariantUpdate = await other
    .from("product_variants")
    .update({ price_cents: 1600 })
    .eq("id", adminVariantId);
  assert(!adminVariantUpdate.error, `Admin should update product_variants: ${adminVariantUpdate.error?.message}`);

  const adminImageDelete = await other.from("product_images").delete().eq("id", adminImageId);
  assert(!adminImageDelete.error, `Admin should delete product_images: ${adminImageDelete.error?.message}`);
  const adminVariantDelete = await other.from("product_variants").delete().eq("id", adminVariantId);
  assert(!adminVariantDelete.error, `Admin should delete product_variants: ${adminVariantDelete.error?.message}`);

  // Denied inserts must not leave rows behind (42501 or silent policy denial).
  const { data: anonHackLeft } = await admin.from("product_variants").select("id").eq("sku", "ANON-HACK");
  assert((anonHackLeft ?? []).length === 0, "Anon insert left a product_variants row.");
  const { data: custHackLeft } = await admin.from("product_variants").select("id").eq("sku", "CUST-HACK");
  assert((custHackLeft ?? []).length === 0, "Customer insert left a product_variants row.");
  const { data: anonImageLeft } = await admin
    .from("product_images")
    .select("id")
    .eq("url", "https://lh3.googleusercontent.com/rls-anon.png");
  assert((anonImageLeft ?? []).length === 0, "Anon insert left a product_images row.");
  const { data: custImageLeft } = await admin
    .from("product_images")
    .select("id")
    .eq("url", "https://lh3.googleusercontent.com/rls-customer.png");
  assert((custImageLeft ?? []).length === 0, "Customer insert left a product_images row.");

  // Unpublished product: anon and customer see 0 images/variants; admin still sees them.
  const unpublishedId = "b9999999-9999-4999-8999-999999999997";
  const unpublishedImageId = "c9999999-9999-4999-8999-999999999998";
  const unpublishedVariantId = "d9999999-9999-4999-8999-999999999998";
  const unpublishedInsert = await other.from("products").insert({
    ...productRow,
    id: unpublishedId,
    name: "Unpublished PDP Probe",
    slug: "unpublished-pdp-probe",
    price_cents: 2200,
    stock: 3,
    published: false,
  });
  assert(!unpublishedInsert.error, `Admin should insert unpublished probe: ${unpublishedInsert.error?.message}`);
  const unpublishedImageInsert = await other.from("product_images").insert({
    id: unpublishedImageId,
    product_id: unpublishedId,
    url: "https://lh3.googleusercontent.com/rls-unpublished.png",
    alt: "Unpublished probe image",
    sort_order: 1,
  });
  assert(
    !unpublishedImageInsert.error,
    `Admin should insert unpublished image: ${unpublishedImageInsert.error?.message}`,
  );
  const unpublishedVariantInsert = await other.from("product_variants").insert({
    id: unpublishedVariantId,
    product_id: unpublishedId,
    label: "Unpublished size",
    price_cents: 2200,
    sku: "UNPUB-PROBE",
    sort_order: 1,
    active: true,
  });
  assert(
    !unpublishedVariantInsert.error,
    `Admin should insert unpublished variant: ${unpublishedVariantInsert.error?.message}`,
  );

  const { data: anonUnpubImages } = await visitor
    .from("product_images")
    .select("id")
    .eq("product_id", unpublishedId);
  assert((anonUnpubImages ?? []).length === 0, "Anon can read product_images for an unpublished product.");
  const { data: anonUnpubVariants } = await visitor
    .from("product_variants")
    .select("id")
    .eq("product_id", unpublishedId);
  assert((anonUnpubVariants ?? []).length === 0, "Anon can read product_variants for an unpublished product.");

  const { data: buyerUnpubImages } = await buyer
    .from("product_images")
    .select("id")
    .eq("product_id", unpublishedId);
  assert((buyerUnpubImages ?? []).length === 0, "Customer can read product_images for an unpublished product.");
  const { data: buyerUnpubVariants } = await buyer
    .from("product_variants")
    .select("id")
    .eq("product_id", unpublishedId);
  assert(
    (buyerUnpubVariants ?? []).length === 0,
    "Customer can read product_variants for an unpublished product.",
  );

  const { data: adminUnpubImages } = await other
    .from("product_images")
    .select("id")
    .eq("product_id", unpublishedId);
  assert((adminUnpubImages ?? []).length >= 1, "Admin should read product_images for an unpublished product.");
  const { data: adminUnpubVariants } = await other
    .from("product_variants")
    .select("id")
    .eq("product_id", unpublishedId);
  assert(
    (adminUnpubVariants ?? []).length >= 1,
    "Admin should read product_variants for an unpublished product.",
  );

  // Published product: inactive variants stay admin-only; active variants and images stay public.
  const publishedProbeId = "b9999999-9999-4999-8999-999999999996";
  const publishedImageId = "c9999999-9999-4999-8999-999999999997";
  const activeVariantId = "d9999999-9999-4999-8999-999999999997";
  const inactiveVariantId = "d9999999-9999-4999-8999-999999999996";
  const publishedInsert = await other.from("products").insert({
    ...productRow,
    id: publishedProbeId,
    name: "Published PDP Probe",
    slug: "published-pdp-probe",
    price_cents: 3300,
    stock: 5,
    published: true,
  });
  assert(!publishedInsert.error, `Admin should insert published probe: ${publishedInsert.error?.message}`);
  const publishedImageInsert = await other.from("product_images").insert({
    id: publishedImageId,
    product_id: publishedProbeId,
    url: "https://lh3.googleusercontent.com/rls-published.png",
    alt: "Published probe image",
    sort_order: 1,
  });
  assert(
    !publishedImageInsert.error,
    `Admin should insert published image: ${publishedImageInsert.error?.message}`,
  );
  const activeVariantInsert = await other.from("product_variants").insert({
    id: activeVariantId,
    product_id: publishedProbeId,
    label: "Active size",
    price_cents: 3300,
    sku: "PUB-ACTIVE",
    sort_order: 1,
    active: true,
  });
  assert(!activeVariantInsert.error, `Admin should insert active variant: ${activeVariantInsert.error?.message}`);
  const inactiveVariantInsert = await other.from("product_variants").insert({
    id: inactiveVariantId,
    product_id: publishedProbeId,
    label: "Inactive size",
    price_cents: 4400,
    sku: "PUB-INACTIVE",
    sort_order: 2,
    active: false,
  });
  assert(
    !inactiveVariantInsert.error,
    `Admin should insert inactive variant: ${inactiveVariantInsert.error?.message}`,
  );

  const { data: anonPubImages } = await visitor
    .from("product_images")
    .select("id")
    .eq("product_id", publishedProbeId);
  assert((anonPubImages ?? []).length >= 1, "Anon should read product_images for a published product.");
  const { data: anonActiveVariants } = await visitor
    .from("product_variants")
    .select("id")
    .eq("product_id", publishedProbeId)
    .eq("id", activeVariantId);
  assert((anonActiveVariants ?? []).length === 1, "Anon should read active product_variants for a published product.");
  const { data: anonInactiveVariants } = await visitor
    .from("product_variants")
    .select("id")
    .eq("id", inactiveVariantId);
  assert((anonInactiveVariants ?? []).length === 0, "Anon can read an inactive product_variant.");

  const { data: buyerInactiveVariants } = await buyer
    .from("product_variants")
    .select("id")
    .eq("id", inactiveVariantId);
  assert((buyerInactiveVariants ?? []).length === 0, "Customer can read an inactive product_variant.");
  const { data: adminInactiveVariants } = await other
    .from("product_variants")
    .select("id")
    .eq("id", inactiveVariantId);
  assert((adminInactiveVariants ?? []).length === 1, "Admin should read an inactive product_variant.");

  // Non-admins cannot UPDATE or DELETE images/variants; service re-read must be unchanged.
  const { data: imageBeforeWrite } = await admin
    .from("product_images")
    .select("id, alt, sort_order, url")
    .eq("id", publishedImageId)
    .single();
  const { data: variantBeforeWrite } = await admin
    .from("product_variants")
    .select("id, label, price_cents, sku, active")
    .eq("id", activeVariantId)
    .single();
  assert(imageBeforeWrite && variantBeforeWrite, "Probe image/variant missing before write-deny checks.");

  const anonImageUpdate = await visitor
    .from("product_images")
    .update({ alt: "anon-mutated" })
    .eq("id", publishedImageId)
    .select("id");
  assert(
    anonImageUpdate.error || (anonImageUpdate.data ?? []).length === 0,
    "Anon update of product_images should be refused or affect 0 rows.",
  );
  const anonVariantUpdate = await visitor
    .from("product_variants")
    .update({ price_cents: 1 })
    .eq("id", activeVariantId)
    .select("id");
  assert(
    anonVariantUpdate.error || (anonVariantUpdate.data ?? []).length === 0,
    "Anon update of product_variants should be refused or affect 0 rows.",
  );
  const anonImageDelete = await visitor.from("product_images").delete().eq("id", publishedImageId).select("id");
  assert(
    anonImageDelete.error || (anonImageDelete.data ?? []).length === 0,
    "Anon delete of product_images should be refused or affect 0 rows.",
  );
  const anonVariantDelete = await visitor
    .from("product_variants")
    .delete()
    .eq("id", activeVariantId)
    .select("id");
  assert(
    anonVariantDelete.error || (anonVariantDelete.data ?? []).length === 0,
    "Anon delete of product_variants should be refused or affect 0 rows.",
  );

  const buyerImageUpdate = await buyer
    .from("product_images")
    .update({ alt: "customer-mutated" })
    .eq("id", publishedImageId)
    .select("id");
  assert(
    buyerImageUpdate.error || (buyerImageUpdate.data ?? []).length === 0,
    "Customer update of product_images should be refused or affect 0 rows.",
  );
  const buyerVariantUpdate = await buyer
    .from("product_variants")
    .update({ price_cents: 2 })
    .eq("id", activeVariantId)
    .select("id");
  assert(
    buyerVariantUpdate.error || (buyerVariantUpdate.data ?? []).length === 0,
    "Customer update of product_variants should be refused or affect 0 rows.",
  );
  const buyerImageDelete = await buyer.from("product_images").delete().eq("id", publishedImageId).select("id");
  assert(
    buyerImageDelete.error || (buyerImageDelete.data ?? []).length === 0,
    "Customer delete of product_images should be refused or affect 0 rows.",
  );
  const buyerVariantDelete = await buyer
    .from("product_variants")
    .delete()
    .eq("id", activeVariantId)
    .select("id");
  assert(
    buyerVariantDelete.error || (buyerVariantDelete.data ?? []).length === 0,
    "Customer delete of product_variants should be refused or affect 0 rows.",
  );

  const { data: imageAfterWrite } = await admin
    .from("product_images")
    .select("id, alt, sort_order, url")
    .eq("id", publishedImageId)
    .single();
  assert(
    imageAfterWrite?.alt === imageBeforeWrite.alt &&
      imageAfterWrite?.url === imageBeforeWrite.url &&
      imageAfterWrite?.sort_order === imageBeforeWrite.sort_order,
    "Non-admin write changed a product_images row.",
  );
  const { data: variantAfterWrite } = await admin
    .from("product_variants")
    .select("id, label, price_cents, sku, active")
    .eq("id", activeVariantId)
    .single();
  assert(
    variantAfterWrite?.label === variantBeforeWrite.label &&
      variantAfterWrite?.price_cents === variantBeforeWrite.price_cents &&
      variantAfterWrite?.sku === variantBeforeWrite.sku &&
      variantAfterWrite?.active === variantBeforeWrite.active,
    "Non-admin write changed a product_variants row.",
  );

  const seoPath = `/commerce-seo-${stamp}`;
  const seoRenamed = `${seoPath}-renamed`;
  const seoInsert = await other.from("seo_entries").insert({
    path: seoPath,
    title: "Commerce SEO",
    description: "Used by the commerce desk checks.",
  });
  assert(!seoInsert.error, `Admin should insert seo_entries: ${seoInsert.error?.message}`);
  const seoDuplicate = await other.from("seo_entries").insert({
    path: seoPath,
    title: "Commerce SEO duplicate",
    description: "Second insert of the same path must hit unique violation.",
  });
  assert(seoDuplicate.error, "Duplicate SEO path should fail.");
  assert(
    seoDuplicate.error.code === "23505",
    `Duplicate SEO path should be 23505, saw ${seoDuplicate.error.code}: ${seoDuplicate.error.message}`,
  );
  const seoRename = await other
    .from("seo_entries")
    .update({
      path: seoRenamed,
      title: "Commerce SEO renamed",
      description: "Used by the commerce desk checks.",
      updated_at: new Date().toISOString(),
    })
    .eq("path", seoPath)
    .select("path");
  assert(!seoRename.error && (seoRename.data ?? []).length === 1, seoRename.error?.message ?? "SEO rename failed.");
  const { data: oldSeo } = await admin.from("seo_entries").select("path").eq("path", seoPath).maybeSingle();
  assert(!oldSeo, "SEO rename left the original path.");
  const customerSeo = await buyer.from("seo_entries").insert({
    path: `/customer-seo-${stamp}`,
    title: "Nope",
    description: "Customers must not write SEO rows.",
  });
  assert(customerSeo.error, "Customer should not insert seo_entries.");
  const seoDelete = await other.from("seo_entries").delete().eq("path", seoRenamed);
  assert(!seoDelete.error, `Admin should delete seo_entries: ${seoDelete.error?.message}`);

  // Fresh buyer for every place_order after the rate-limit probe (buyer already used 5 attempts).
  const fixtureEmail = `fixture.${stamp}@earthhitta.test`;
  const { data: fixtureAuth, error: fixtureCreateError } = await admin.auth.admin.createUser({
    email: fixtureEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Fixture Buyer" },
  });
  assert(!fixtureCreateError && fixtureAuth?.user, fixtureCreateError?.message ?? "Could not create fixture buyer.");
  created.push(fixtureAuth.user.id);
  const fixtureBuyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const fixtureSignIn = await fixtureBuyer.auth.signInWithPassword({ email: fixtureEmail, password });
  assert(!fixtureSignIn.error, fixtureSignIn.error?.message ?? "Fixture buyer could not sign in.");
  const { data: fixtureCart, error: fixtureCartError } = await fixtureBuyer.from("carts").select("id").single();
  assert(!fixtureCartError && fixtureCart, "Fixture buyer did not receive a bag.");
  const fixtureAddress = {
    ...address,
    p_full_name: "Fixture Buyer",
  };

  // Desk order-id search relies on generated id_text (orderDeskSearchOr lives in TS; this .mjs asserts the column).
  await admin.from("order_attempts").delete().eq("user_id", fixtureAuth.user.id);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);
  await fixtureBuyer.from("cart_items").delete().eq("cart_id", fixtureCart.id);
  await fixtureBuyer.from("cart_items").insert({ cart_id: fixtureCart.id, product_id: productId, quantity: 7 });
  const { data: searchOrderId, error: searchOrderPlaceError } = await fixtureBuyer.rpc("place_order", {
    ...fixtureAddress,
    p_phone: "9000000093",
    p_idempotency_key: `units-search-${stamp}`,
  });
  assert(!searchOrderPlaceError && searchOrderId, searchOrderPlaceError?.message ?? "Order-id search fixture was not placed.");
  const idFragment = String(searchOrderId).slice(0, 8);
  const { data: idHits, error: idSearchError } = await other
    .from("orders")
    .select("id")
    .ilike("id_text", `%${idFragment}%`);
  assert(!idSearchError, `Order id_text search failed: ${idSearchError?.message}`);
  assert(
    (idHits ?? []).some((row) => row.id === searchOrderId),
    `Order id fragment ${idFragment} should find ${searchOrderId}.`,
  );
  const { data: garbageHits, error: garbageSearchError } = await other
    .from("orders")
    .select("id")
    .ilike("id_text", "%zz-no-such-order-fragment%");
  assert(!garbageSearchError, `Non-matching id_text search should not crash: ${garbageSearchError?.message}`);
  assert(
    !(garbageHits ?? []).some((row) => row.id === searchOrderId),
    "Non-matching id_text search must not match the search fixture order.",
  );
  const { error: cancelSearchOrder } = await fixtureBuyer.rpc("cancel_order", { p_order: searchOrderId });
  assert(!cancelSearchOrder, cancelSearchOrder?.message ?? "Could not cancel order-id search fixture.");
  const { error: selfRoleError } = await other.rpc("set_customer_role", { p_user: created[1], p_role: "customer" });
  assert(selfRoleError, "Admin must not change their own role.");
  assert(String(selfRoleError.message).includes("own role"), `Self-role message unexpected: ${selfRoleError.message}`);

  const { error: nonAdminRoleError } = await buyer.rpc("set_customer_role", {
    p_user: created[1],
    p_role: "customer",
  });
  assert(nonAdminRoleError, "Non-admin must not call set_customer_role.");
  assert(
    String(nonAdminRoleError.message).includes("administrator") || String(nonAdminRoleError.message).toLowerCase().includes("permission"),
    `Non-admin role message unexpected: ${nonAdminRoleError.message}`,
  );

  const prosecdef = pgScalar(`
    SELECT prosecdef::text
    FROM pg_proc
    WHERE proname = 'product_units_sold'
      AND pronamespace = 'public'::regnamespace
      AND pronargs = 0
  `);
  assert(prosecdef === "t" || prosecdef === "true", `product_units_sold must be SECURITY DEFINER, saw '${prosecdef}'.`);
  const searchPath = pgScalar(`
    SELECT coalesce(array_to_string(proconfig, ','), '')
    FROM pg_proc
    WHERE proname = 'product_units_sold'
      AND pronamespace = 'public'::regnamespace
      AND pronargs = 0
  `);
  assert(
    searchPath.toLowerCase().includes("search_path=public") || searchPath.toLowerCase().includes("search_path = public"),
    `product_units_sold must pin search_path, saw '${searchPath}'.`,
  );
  const anonExec = pgScalar(`
    SELECT has_function_privilege('anon', 'public.product_units_sold()', 'EXECUTE')::text
  `);
  assert(anonExec === "f" || anonExec === "false", `anon must not EXECUTE product_units_sold, saw '${anonExec}'.`);
  const publicExec = pgScalar(`
    SELECT has_function_privilege('public', 'public.product_units_sold()', 'EXECUTE')::text
  `);
  assert(publicExec === "f" || publicExec === "false", `PUBLIC must not EXECUTE product_units_sold, saw '${publicExec}'.`);

  const { error: anonUnitsError } = await anonCatalog.rpc("product_units_sold");
  assert(anonUnitsError, "Anon must not call product_units_sold.");

  const { error: customerUnitsError } = await buyer.rpc("product_units_sold");
  assert(customerUnitsError, "Customer must not call product_units_sold.");
  assert(
    String(customerUnitsError.message).includes("administrator") || String(customerUnitsError.message).toLowerCase().includes("permission"),
    `Customer units message unexpected: ${customerUnitsError.message}`,
  );

  // Baseline units for Mindful Herbal Tea (paid-only — ADMIN_ROADMAP B4 / payment_status = paid).
  await admin.from("order_attempts").delete().eq("user_id", fixtureAuth.user.id);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);
  await fixtureBuyer.from("cart_items").delete().eq("cart_id", fixtureCart.id);

  const unitsBefore = await other.rpc("product_units_sold");
  assert(!unitsBefore.error, `product_units_sold should run for admin: ${unitsBefore.error?.message}`);
  assert(Array.isArray(unitsBefore.data), "product_units_sold should return rows.");
  const teaUnits = (rows) => {
    const row = (rows ?? []).find((entry) => entry.product_id === productId);
    return Number(row?.units ?? 0);
  };
  const baselineTea = teaUnits(unitsBefore.data);

  await fixtureBuyer.from("cart_items").insert({ cart_id: fixtureCart.id, product_id: productId, quantity: 7 });
  const { data: countedOrderId, error: countedOrderError } = await fixtureBuyer.rpc("place_order", {
    ...fixtureAddress,
    p_phone: "9000000091",
    p_idempotency_key: `units-active-${stamp}`,
  });
  assert(!countedOrderError && countedOrderId, countedOrderError?.message ?? "Units-sold active order was not placed.");

  // Paid-only rule: mark the counted order paid before asserting +7 (cancel_order refuses paid).
  const { error: markCountedPaid } = await admin
    .from("orders")
    .update({ payment_status: "paid" })
    .eq("id", countedOrderId);
  assert(!markCountedPaid, markCountedPaid?.message ?? "Could not mark counted units order paid.");

  const unitsActive = await other.rpc("product_units_sold");
  assert(!unitsActive.error, unitsActive.error?.message ?? "product_units_sold failed after place.");
  assert(
    teaUnits(unitsActive.data) === baselineTea + 7,
    `Paid order should add 7 units, baseline ${baselineTea}, saw ${teaUnits(unitsActive.data)}.`,
  );

  await fixtureBuyer.from("cart_items").delete().eq("cart_id", fixtureCart.id);
  await fixtureBuyer.from("cart_items").insert({ cart_id: fixtureCart.id, product_id: productId, quantity: 7 });
  const { data: cancelledUnitsOrderId, error: cancelledUnitsError } = await fixtureBuyer.rpc("place_order", {
    ...fixtureAddress,
    p_phone: "9000000092",
    p_idempotency_key: `units-cancel-${stamp}`,
  });
  assert(!cancelledUnitsError && cancelledUnitsOrderId, cancelledUnitsError?.message ?? "Units-sold cancel order was not placed.");
  const { error: cancelUnitsOrder } = await fixtureBuyer.rpc("cancel_order", { p_order: cancelledUnitsOrderId });
  assert(!cancelUnitsOrder, cancelUnitsOrder?.message ?? "Could not cancel units-sold probe order.");

  const unitsAfterCancel = await other.rpc("product_units_sold");
  assert(!unitsAfterCancel.error, unitsAfterCancel.error?.message ?? "product_units_sold failed after cancel.");
  assert(
    teaUnits(unitsAfterCancel.data) === baselineTea + 7,
    `Cancelled order must not add units, expected ${baselineTea + 7}, saw ${teaUnits(unitsAfterCancel.data)}.`,
  );

  const { error: deleteCounted } = await admin.from("orders").delete().eq("id", countedOrderId);
  assert(!deleteCounted, deleteCounted?.message ?? "Could not delete the paid counted units order.");
  const unitsRestored = await other.rpc("product_units_sold");
  assert(!unitsRestored.error, unitsRestored.error?.message ?? "product_units_sold failed after restore.");
  assert(
    teaUnits(unitsRestored.data) === baselineTea,
    `After deleting the paid counted order, units should return to ${baselineTea}, saw ${teaUnits(unitsRestored.data)}.`,
  );

  // Paid-only units sold (owner Dec 10 / B4): same check as revenue and spentCents intend —
  // payment_status = 'paid' (mirror fulfill_order / bookShipment / webhook writer).
  await admin.from("order_attempts").delete().eq("user_id", fixtureAuth.user.id);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);
  await fixtureBuyer.from("cart_items").delete().eq("cart_id", fixtureCart.id);

  const unitsPaidBaseline = await other.rpc("product_units_sold");
  assert(!unitsPaidBaseline.error, `product_units_sold baseline for paid-only: ${unitsPaidBaseline.error?.message}`);
  const baselinePaidOnly = teaUnits(unitsPaidBaseline.data);

  const placePaidOnlyFixture = async (quantity, phoneSuffix, keySuffix) => {
    await fixtureBuyer.from("cart_items").delete().eq("cart_id", fixtureCart.id);
    await fixtureBuyer.from("cart_items").insert({ cart_id: fixtureCart.id, product_id: productId, quantity });
    const { data: fixtureOrderId, error: fixtureError } = await fixtureBuyer.rpc("place_order", {
      ...fixtureAddress,
      p_phone: `90000001${phoneSuffix}`,
      p_idempotency_key: `units-paid-only-${keySuffix}-${stamp}`,
    });
    assert(!fixtureError && fixtureOrderId, fixtureError?.message ?? `Paid-only fixture ${keySuffix} was not placed.`);
    return fixtureOrderId;
  };

  // 1. Pending (unpaid) placed order — must not count.
  const unpaidUnitsOrderId = await placePaidOnlyFixture(7, "01", "unpaid");
  const { data: unpaidRow } = await admin
    .from("orders")
    .select("status, payment_status")
    .eq("id", unpaidUnitsOrderId)
    .single();
  assert(unpaidRow?.status === "placed" && unpaidRow?.payment_status === "unpaid", "Unpaid fixture must stay placed/unpaid.");

  // 2. Failed payment, still placed (not cancelled) — must not count.
  const failedUnitsOrderId = await placePaidOnlyFixture(7, "02", "failed");
  const { error: markFailed } = await admin
    .from("orders")
    .update({ payment_status: "failed" })
    .eq("id", failedUnitsOrderId);
  assert(!markFailed, markFailed?.message ?? "Could not mark failed-payment fixture.");
  const { data: failedRow } = await admin
    .from("orders")
    .select("status, payment_status")
    .eq("id", failedUnitsOrderId)
    .single();
  assert(failedRow?.status === "placed" && failedRow?.payment_status === "failed", "Failed fixture must stay placed/failed.");

  // 3. Cancelled unpaid order — must not count.
  const cancelledUnpaidOrderId = await placePaidOnlyFixture(7, "03", "cancelled-unpaid");
  const { error: cancelUnpaidOnlyFixture } = await fixtureBuyer.rpc("cancel_order", { p_order: cancelledUnpaidOrderId });
  assert(!cancelUnpaidOnlyFixture, cancelUnpaidOnlyFixture?.message ?? "Could not cancel unpaid cancel fixture.");

  // 4. Paid placed order — counts its quantity only.
  const paidUnitsOrderId = await placePaidOnlyFixture(7, "04", "paid");
  const { error: markPaid } = await admin
    .from("orders")
    .update({ payment_status: "paid" })
    .eq("id", paidUnitsOrderId);
  assert(!markPaid, markPaid?.message ?? "Could not mark paid fixture.");
  const { data: paidRow } = await admin
    .from("orders")
    .select("status, payment_status, total_cents")
    .eq("id", paidUnitsOrderId)
    .single();
  assert(paidRow?.status === "placed" && paidRow?.payment_status === "paid", "Paid fixture must stay placed/paid.");

  // 5. Paid then status cancelled in two admin updates — must not count (same isPaidRevenueOrder rule).
  // Kept instead of a one-shot cancelled-paid insert so this block stays within place_order's 5/10min rate limit.
  const paidThenCancelledOrderId = await placePaidOnlyFixture(7, "05", "paid-cancelled");
  const { error: markPaidThenCancelled } = await admin
    .from("orders")
    .update({ payment_status: "paid" })
    .eq("id", paidThenCancelledOrderId);
  assert(!markPaidThenCancelled, markPaidThenCancelled?.message ?? "Could not mark paid-then-cancelled fixture paid.");
  const { error: setCancelledStatus } = await admin
    .from("orders")
    .update({ status: "cancelled" })
    .eq("id", paidThenCancelledOrderId);
  assert(!setCancelledStatus, setCancelledStatus?.message ?? "Could not set paid order status to cancelled.");
  const { data: paidCancelledRow } = await admin
    .from("orders")
    .select("status, payment_status, total_cents")
    .eq("id", paidThenCancelledOrderId)
    .single();
  assert(
    paidCancelledRow?.status === "cancelled" && paidCancelledRow?.payment_status === "paid",
    "Paid-then-cancelled fixture must stay payment_status paid with status cancelled.",
  );

  const unitsPaidOnly = await other.rpc("product_units_sold");
  assert(!unitsPaidOnly.error, unitsPaidOnly.error?.message ?? "product_units_sold failed for paid-only fixtures.");
  assert(
    teaUnits(unitsPaidOnly.data) === baselinePaidOnly + 7,
    `product_units_sold must equal paid non-cancelled quantity only (baseline ${baselinePaidOnly} + 7), saw ${teaUnits(unitsPaidOnly.data)}.`,
  );

  // Desk revenue / spentCents use isPaidRevenueOrder in app code; assert the same row filter here.
  const { data: revenueProbeRows, error: revenueProbeError } = await admin
    .from("orders")
    .select("id, status, payment_status, total_cents")
    .in("id", [
      paidUnitsOrderId,
      paidThenCancelledOrderId,
      unpaidUnitsOrderId,
      failedUnitsOrderId,
      cancelledUnpaidOrderId,
    ]);
  assert(!revenueProbeError, revenueProbeError?.message ?? "Could not load revenue probe rows.");
  const paidRevenueCents = (revenueProbeRows ?? [])
    .filter((row) => row.payment_status === "paid" && row.status !== "cancelled")
    .reduce((sum, row) => sum + Number(row.total_cents ?? 0), 0);
  assert(
    paidRevenueCents === Number(paidRow?.total_cents ?? 0),
    `Paid non-cancelled revenue probe should equal the paid fixture only, expected ${paidRow?.total_cents}, saw ${paidRevenueCents}.`,
  );
  assert(
    !(revenueProbeRows ?? []).some(
      (row) => row.id === paidThenCancelledOrderId && row.payment_status === "paid" && row.status !== "cancelled",
    ),
    "Paid-then-cancelled order must be excluded from paid-revenue probe.",
  );

  // Non-admin refusal still holds with fixtures present.
  const { error: customerUnitsWhileFixtures } = await buyer.rpc("product_units_sold");
  assert(customerUnitsWhileFixtures, "Customer must not call product_units_sold with fixtures present.");

  // Clean up paid-only fixtures (paid cannot cancel_order; paid+cancelled deleted via admin).
  const { error: cancelUnpaidFixture } = await fixtureBuyer.rpc("cancel_order", { p_order: unpaidUnitsOrderId });
  assert(!cancelUnpaidFixture, cancelUnpaidFixture?.message ?? "Could not cancel unpaid paid-only fixture.");
  const { error: cancelFailedFixture } = await fixtureBuyer.rpc("cancel_order", { p_order: failedUnitsOrderId });
  assert(!cancelFailedFixture, cancelFailedFixture?.message ?? "Could not cancel failed paid-only fixture.");
  const { error: deletePaidFixture } = await admin.from("orders").delete().eq("id", paidUnitsOrderId);
  assert(!deletePaidFixture, deletePaidFixture?.message ?? "Could not delete paid fixture order.");
  const { error: deletePaidCancelledFixture } = await admin.from("orders").delete().eq("id", paidThenCancelledOrderId);
  assert(!deletePaidCancelledFixture, deletePaidCancelledFixture?.message ?? "Could not delete paid-then-cancelled fixture.");
  await admin.from("orders").delete().in("id", [unpaidUnitsOrderId, failedUnitsOrderId, cancelledUnpaidOrderId]);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);
  await fixtureBuyer.from("cart_items").delete().eq("cart_id", fixtureCart.id);

  const unitsAfterPaidOnlyCleanup = await other.rpc("product_units_sold");
  assert(!unitsAfterPaidOnlyCleanup.error, unitsAfterPaidOnlyCleanup.error?.message ?? "product_units_sold failed after paid-only cleanup.");
  assert(
    teaUnits(unitsAfterPaidOnlyCleanup.data) === baselinePaidOnly,
    `After paid-only fixture cleanup, units should return to ${baselinePaidOnly}, saw ${teaUnits(unitsAfterPaidOnlyCleanup.data)}.`,
  );

  // Phase 1 PR1 B3 option (b): cancel_order shipment rules
  await buyer.from("cart_items").delete().eq("cart_id", cart.id);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);
  if (buyerUser) {
    await admin.from("order_attempts").delete().eq("user_id", buyerUser.id);
  }

  async function placeTestOrder(keySuffix) {
    if (buyerUser) {
      await admin.from("order_attempts").delete().eq("user_id", buyerUser.id);
    }
    await buyer.from("cart_items").delete().eq("cart_id", cart.id);
    await buyer.from("cart_items").insert({ cart_id: cart.id, product_id: productId, quantity: 7 });
    const { data: id, error } = await buyer.rpc("place_order", {
      ...address,
      p_phone: "9000000010",
      p_idempotency_key: `p1b3-${Date.now()}-${keySuffix}`,
    });
    assert(!error && id, error?.message ?? `Could not place ${keySuffix} order.`);
    return id;
  }

  // fulfill_order rejects unpaid
  const unpaidFulfillId = await placeTestOrder("unpaid-fulfill");
  const unpaidFulfill = await buyer.rpc("fulfill_order", { p_order: unpaidFulfillId });
  assert(unpaidFulfill.error, "Unpaid fulfill should fail for a customer.");
  const unpaidFulfillAdmin = await other.rpc("fulfill_order", { p_order: unpaidFulfillId });
  assert(unpaidFulfillAdmin.error, "Unpaid fulfill should fail for an admin.");
  assert(String(unpaidFulfillAdmin.error.message).includes("paid"), unpaidFulfillAdmin.error.message);
  await buyer.rpc("cancel_order", { p_order: unpaidFulfillId });

  // unpaid + queued + null awb → cancel succeeds; order+shipment cancelled; stock restored
  const queuedCancelId = await placeTestOrder("queued-cancel");
  const { data: stockBeforeQueued } = await admin.from("products").select("stock").eq("id", productId).single();
  await admin.from("shipments").upsert({
    order_id: queuedCancelId,
    provider: "shiprocket",
    status: "queued",
    awb: null,
    updated_at: new Date().toISOString(),
  });
  const { error: queuedCancelError } = await buyer.rpc("cancel_order", { p_order: queuedCancelId });
  assert(!queuedCancelError, queuedCancelError?.message ?? "Unpaid queued cancel failed.");
  const { data: queuedCancelled } = await buyer.from("orders").select("status").eq("id", queuedCancelId).single();
  assert(queuedCancelled?.status === "cancelled", `Expected cancelled, got ${queuedCancelled?.status}.`);
  const { data: queuedShipment } = await admin
    .from("shipments")
    .select("status, awb")
    .eq("order_id", queuedCancelId)
    .single();
  assert(queuedShipment?.status === "cancelled", `Expected shipment cancelled, got ${queuedShipment?.status}.`);
  assert(queuedShipment?.awb == null, "Queued cancel should leave awb null.");
  const { data: stockAfterQueued } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterQueued.stock === stockBeforeQueued.stock + 7, "Queued cancel did not restore stock.");

  // unpaid + failed + null awb → cancel succeeds; order+shipment cancelled; stock restored
  const failedCancelId = await placeTestOrder("failed-cancel");
  const { data: stockBeforeFailed } = await admin.from("products").select("stock").eq("id", productId).single();
  await admin.from("shipments").upsert({
    order_id: failedCancelId,
    provider: "shiprocket",
    status: "failed",
    awb: null,
    updated_at: new Date().toISOString(),
  });
  const { error: failedCancelError } = await buyer.rpc("cancel_order", { p_order: failedCancelId });
  assert(!failedCancelError, failedCancelError?.message ?? "Unpaid failed cancel failed.");
  const { data: failedCancelled } = await buyer.from("orders").select("status").eq("id", failedCancelId).single();
  assert(failedCancelled?.status === "cancelled", `Expected cancelled, got ${failedCancelled?.status}.`);
  const { data: failedShipment } = await admin
    .from("shipments")
    .select("status, awb")
    .eq("order_id", failedCancelId)
    .single();
  assert(failedShipment?.status === "cancelled", `Expected shipment cancelled, got ${failedShipment?.status}.`);
  assert(failedShipment?.awb == null, "Failed cancel should leave awb null.");
  const { data: stockAfterFailed } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterFailed.stock === stockBeforeFailed.stock + 7, "Failed cancel did not restore stock.");

  // unpaid + booked → cancel refused
  const bookedCancelId = await placeTestOrder("booked-cancel");
  const { data: stockBeforeBooked } = await admin.from("products").select("stock").eq("id", productId).single();
  await admin.from("shipments").upsert({
    order_id: bookedCancelId,
    provider: "shiprocket",
    status: "booked",
    awb: null,
    updated_at: new Date().toISOString(),
  });
  const bookedCancel = await buyer.rpc("cancel_order", { p_order: bookedCancelId });
  assert(bookedCancel.error, "Booked shipment cancel should fail.");
  assert(String(bookedCancel.error.message).includes("shipment"), bookedCancel.error.message);
  const { data: stockAfterBooked } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterBooked.stock === stockBeforeBooked.stock, "Booked cancel changed stock.");
  await admin.from("orders").update({ status: "cancelled" }).eq("id", bookedCancelId);
  await admin.from("products").update({ stock: stockBeforeBooked.stock + 7 }).eq("id", productId);

  // unpaid + non-null awb → cancel refused; order and shipment unchanged
  const awbCancelId = await placeTestOrder("awb-cancel");
  const { data: stockBeforeAwb } = await admin.from("products").select("stock").eq("id", productId).single();
  await admin.from("shipments").upsert({
    order_id: awbCancelId,
    provider: "shiprocket",
    status: "queued",
    awb: "TESTAWB1",
    updated_at: new Date().toISOString(),
  });
  const awbCancel = await buyer.rpc("cancel_order", { p_order: awbCancelId });
  assert(awbCancel.error, "AWB shipment cancel should fail.");
  assert(String(awbCancel.error.message).includes("shipment"), awbCancel.error.message);
  const { data: awbOrder } = await admin.from("orders").select("status").eq("id", awbCancelId).single();
  assert(awbOrder?.status === "placed", `AWB refuse left order ${awbOrder?.status}.`);
  const { data: awbShipment } = await admin
    .from("shipments")
    .select("status, awb")
    .eq("order_id", awbCancelId)
    .single();
  assert(awbShipment?.status === "queued", `AWB refuse left shipment ${awbShipment?.status}.`);
  assert(awbShipment?.awb === "TESTAWB1", `AWB refuse changed awb to ${awbShipment?.awb}.`);
  const { data: stockAfterAwb } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterAwb.stock === stockBeforeAwb.stock, "AWB cancel changed stock.");
  await admin.from("orders").update({ status: "cancelled" }).eq("id", awbCancelId);
  await admin.from("products").update({ stock: stockBeforeAwb.stock + 7 }).eq("id", productId);

  // paid + queued + null awb → still refused; order and shipment unchanged
  const paidQueuedId = await placeTestOrder("paid-queued");
  const { data: stockBeforePaidQueued } = await admin.from("products").select("stock").eq("id", productId).single();
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", paidQueuedId);
  await admin.from("shipments").upsert({
    order_id: paidQueuedId,
    provider: "shiprocket",
    status: "queued",
    awb: null,
    updated_at: new Date().toISOString(),
  });
  const paidQueuedCancel = await buyer.rpc("cancel_order", { p_order: paidQueuedId });
  assert(paidQueuedCancel.error, "Paid queued cancel should fail.");
  assert(String(paidQueuedCancel.error.message).includes("paid"), paidQueuedCancel.error.message);
  const { data: paidQueuedOrder } = await admin.from("orders").select("status, payment_status").eq("id", paidQueuedId).single();
  assert(paidQueuedOrder?.status === "placed", `Paid refuse left order ${paidQueuedOrder?.status}.`);
  assert(paidQueuedOrder?.payment_status === "paid", `Paid refuse left payment ${paidQueuedOrder?.payment_status}.`);
  const { data: paidQueuedShipment } = await admin
    .from("shipments")
    .select("status, awb")
    .eq("order_id", paidQueuedId)
    .single();
  assert(paidQueuedShipment?.status === "queued", `Paid refuse left shipment ${paidQueuedShipment?.status}.`);
  assert(paidQueuedShipment?.awb == null, "Paid refuse should leave awb null.");
  const { data: stockAfterPaidQueued } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterPaidQueued.stock === stockBeforePaidQueued.stock, "Paid queued cancel changed stock.");

  // paid + failed + null awb → still refused; order and shipment unchanged
  const paidFailedId = await placeTestOrder("paid-failed");
  const { data: stockBeforePaidFailed } = await admin.from("products").select("stock").eq("id", productId).single();
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", paidFailedId);
  await admin.from("shipments").upsert({
    order_id: paidFailedId,
    provider: "shiprocket",
    status: "failed",
    awb: null,
    updated_at: new Date().toISOString(),
  });
  const paidFailedCancel = await buyer.rpc("cancel_order", { p_order: paidFailedId });
  assert(paidFailedCancel.error, "Paid failed cancel should fail.");
  assert(String(paidFailedCancel.error.message).includes("paid"), paidFailedCancel.error.message);
  const { data: paidFailedOrder } = await admin.from("orders").select("status, payment_status").eq("id", paidFailedId).single();
  assert(paidFailedOrder?.status === "placed", `Paid failed refuse left order ${paidFailedOrder?.status}.`);
  assert(paidFailedOrder?.payment_status === "paid", `Paid failed refuse left payment ${paidFailedOrder?.payment_status}.`);
  const { data: paidFailedShipment } = await admin
    .from("shipments")
    .select("status, awb")
    .eq("order_id", paidFailedId)
    .single();
  assert(paidFailedShipment?.status === "failed", `Paid failed refuse left shipment ${paidFailedShipment?.status}.`);
  assert(paidFailedShipment?.awb == null, "Paid failed refuse should leave awb null.");
  const { data: stockAfterPaidFailed } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterPaidFailed.stock === stockBeforePaidFailed.stock, "Paid failed cancel changed stock.");

  // paid with no shipment → cancel refused, stock unchanged
  const paidPlainId = await placeTestOrder("paid-plain");
  const { data: stockBeforePaidPlain } = await admin.from("products").select("stock").eq("id", productId).single();
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", paidPlainId);
  const paidPlainCancel = await buyer.rpc("cancel_order", { p_order: paidPlainId });
  assert(paidPlainCancel.error, "Paid order without shipment should not cancel.");
  assert(String(paidPlainCancel.error.message).includes("paid"), paidPlainCancel.error.message);
  const { data: stockAfterPaidPlain } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterPaidPlain.stock === stockBeforePaidPlain.stock, "Paid plain cancel changed stock.");

  // unpaid + other shipment statuses → cancel refused
  for (const status of ["in_transit", "delivered", "returned", "cancelled"]) {
    const blockedId = await placeTestOrder(`status-${status}`);
    const { data: stockBeforeBlocked } = await admin.from("products").select("stock").eq("id", productId).single();
    await admin.from("shipments").upsert({
      order_id: blockedId,
      provider: "shiprocket",
      status,
      awb: null,
      updated_at: new Date().toISOString(),
    });
    const blockedCancel = await buyer.rpc("cancel_order", { p_order: blockedId });
    assert(blockedCancel.error, `Cancel should fail for shipment status ${status}.`);
    assert(String(blockedCancel.error.message).includes("shipment"), blockedCancel.error.message);
    const { data: stockAfterBlocked } = await admin.from("products").select("stock").eq("id", productId).single();
    assert(stockAfterBlocked.stock === stockBeforeBlocked.stock, `Cancel with ${status} changed stock.`);
    await admin.from("orders").update({ status: "cancelled" }).eq("id", blockedId);
    await admin.from("products").update({ stock: stockBeforeBlocked.stock + 7 }).eq("id", productId);
  }

  // non-owner / non-admin customer cannot cancel someone else's unpaid order
  const foreignId = await placeTestOrder("foreign-owner");
  const foreignCancel = await stranger.rpc("cancel_order", { p_order: foreignId });
  assert(foreignCancel.error, "Non-owner customer cancelled someone else's order.");
  const { data: foreignStillPlaced } = await admin.from("orders").select("status").eq("id", foreignId).single();
  assert(foreignStillPlaced?.status === "placed", `Foreign cancel left status ${foreignStillPlaced?.status}.`);

  // anon cannot cancel (reuses the earlier anonClient)
  const anonCancel = await anonClient.rpc("cancel_order", { p_order: foreignId });
  assert(anonCancel.error, "Anonymous cancel should fail.");
  const { data: afterAnon } = await admin.from("orders").select("status").eq("id", foreignId).single();
  assert(afterAnon?.status === "placed", "Anonymous cancel changed order status.");

  // admin can cancel another user's unpaid order and stock is released
  const { data: stockBeforeAdminCancel } = await admin.from("products").select("stock").eq("id", productId).single();
  const { error: adminCancelError } = await other.rpc("cancel_order", { p_order: foreignId });
  assert(!adminCancelError, adminCancelError?.message ?? "Admin cancel of unpaid order failed.");
  const { data: adminCancelled } = await admin.from("orders").select("status").eq("id", foreignId).single();
  assert(adminCancelled?.status === "cancelled", `Admin cancel left status ${adminCancelled?.status}.`);
  const { data: stockAfterAdminCancel } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterAdminCancel.stock === stockBeforeAdminCancel.stock + 7,
    "Admin cancel did not restore stock.",
  );

  // non-admin and anon cannot fulfill a paid order; admin can
  const fulfillTargetId = await placeTestOrder("fulfill-auth");
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", fulfillTargetId);
  const customerFulfillPaid = await buyer.rpc("fulfill_order", { p_order: fulfillTargetId });
  assert(customerFulfillPaid.error, "Customer fulfilled a paid order.");
  const strangerFulfillPaid = await stranger.rpc("fulfill_order", { p_order: fulfillTargetId });
  assert(strangerFulfillPaid.error, "Non-admin stranger fulfilled a paid order.");
  const anonFulfill = await anonClient.rpc("fulfill_order", { p_order: fulfillTargetId });
  assert(anonFulfill.error, "Anonymous fulfill should fail.");
  const { error: adminFulfillError } = await other.rpc("fulfill_order", { p_order: fulfillTargetId });
  assert(!adminFulfillError, adminFulfillError?.message ?? "Admin fulfill of paid order failed.");
  const { data: fulfilledRow } = await admin.from("orders").select("status").eq("id", fulfillTargetId).single();
  assert(fulfilledRow?.status === "fulfilled", `Admin fulfill left status ${fulfilledRow?.status}.`);

  // Phase 2 PR2: get_own_order_shipment — owner-only status/courier/awb (latest created_at).
  const shipOwnerEmail = `ship.owner.${stamp}@earthhitta.test`;
  const shipOtherEmail = `ship.other.${stamp}@earthhitta.test`;
  for (const [email, fullName] of [
    [shipOwnerEmail, "Ship Owner"],
    [shipOtherEmail, "Ship Other"],
  ]) {
    const { data: shipAuth, error: shipCreateError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    assert(!shipCreateError && shipAuth?.user, shipCreateError?.message ?? `Could not create ${email}.`);
    created.push(shipAuth.user.id);
  }
  const shipOwner = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const shipOther = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const shipOwnerSignIn = await shipOwner.auth.signInWithPassword({ email: shipOwnerEmail, password });
  const shipOtherSignIn = await shipOther.auth.signInWithPassword({ email: shipOtherEmail, password });
  assert(!shipOwnerSignIn.error && !shipOtherSignIn.error, "Shipment fixture accounts could not sign in.");
  const { data: shipOwnerUser } = await shipOwner.auth.getUser();
  assert(shipOwnerUser?.user?.id, "Ship owner session missing.");
  await admin.from("order_attempts").delete().eq("user_id", shipOwnerUser.user.id);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);
  const { data: shipCart, error: shipCartError } = await shipOwner.from("carts").select("id").single();
  assert(!shipCartError && shipCart, "Ship owner did not receive a bag.");
  await shipOwner.from("cart_items").delete().eq("cart_id", shipCart.id);
  await shipOwner.from("cart_items").insert({ cart_id: shipCart.id, product_id: productId, quantity: 7 });
  const shipAddress = {
    p_full_name: "Ship Owner",
    p_line1: "12 Spice Lane",
    p_city: "Kochi",
    p_region: "Kerala",
    p_postal_code: "682001",
    p_country: "India",
    p_phone: "9000000088",
  };
  const { data: shipOrderId, error: shipOrderError } = await shipOwner.rpc("place_order", {
    ...shipAddress,
    p_idempotency_key: `ship-track-${stamp}`,
  });
  assert(!shipOrderError && shipOrderId, shipOrderError?.message ?? "Shipment tracking order was not placed.");
  const { data: shipOrderRow } = await admin.from("orders").select("total_cents, user_id").eq("id", shipOrderId).single();
  assert(shipOrderRow?.total_cents >= 19900, `Tracking fixture must meet ₹199 minimum, saw ${shipOrderRow?.total_cents}.`);
  assert(shipOrderRow?.user_id === shipOwnerUser.user.id, "Tracking order must belong to the ship owner.");

  const shipOrderIdUnique = pgScalar(`
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.shipments'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) ILIKE '%order_id%'
    LIMIT 1
  `);
  assert(shipOrderIdUnique, "Expected a unique constraint on shipments.order_id.");
  // Schema is one row per order; drop uniqueness only for this check so ORDER BY created_at DESC is exercised.
  execFileSync(
    "psql",
    [resolveDbUrl(), "-v", "ON_ERROR_STOP=1", "-c", `ALTER TABLE public.shipments DROP CONSTRAINT ${shipOrderIdUnique};`],
    { encoding: "utf8" },
  );
  let restoredShipOrderUnique = false;
  try {
    const olderCreatedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const newerCreatedAt = new Date().toISOString();
    const { error: olderShipError } = await admin.from("shipments").insert({
      order_id: shipOrderId,
      provider: "shiprocket",
      status: "queued",
      courier: "OldCourier",
      awb: "OLD-AWB",
      last_error: "should-not-leak",
      label_url: "https://secret.example/old-label.pdf",
      created_at: olderCreatedAt,
      updated_at: olderCreatedAt,
    });
    assert(!olderShipError, olderShipError?.message ?? "Could not insert older shipment fixture.");
    const { error: newerShipError } = await admin.from("shipments").insert({
      order_id: shipOrderId,
      provider: "shiprocket",
      status: "in_transit",
      courier: "NewCourier",
      awb: "NEW-AWB",
      last_error: "ops-only-error",
      label_url: "https://secret.example/new-label.pdf",
      created_at: newerCreatedAt,
      updated_at: newerCreatedAt,
    });
    assert(!newerShipError, newerShipError?.message ?? "Could not insert newer shipment fixture.");

    const { data: ownShipment, error: ownShipmentError } = await shipOwner
      .rpc("get_own_order_shipment", { p_order: shipOrderId })
      .maybeSingle();
    assert(!ownShipmentError, ownShipmentError?.message ?? "Owner get_own_order_shipment failed.");
    assert(ownShipment, "Owner should receive the latest shipment row.");
    assert(ownShipment.status === "in_transit", `Expected latest status in_transit, saw ${ownShipment.status}.`);
    assert(ownShipment.courier === "NewCourier", `Expected latest courier NewCourier, saw ${ownShipment.courier}.`);
    assert(ownShipment.awb === "NEW-AWB", `Expected latest awb NEW-AWB, saw ${ownShipment.awb}.`);
    const ownKeys = Object.keys(ownShipment).sort();
    assert(
      ownKeys.join(",") === "awb,courier,status",
      `RPC must return only status/courier/awb keys, saw [${ownKeys.join(", ")}].`,
    );
    assert(ownShipment.last_error === undefined, "RPC must not return last_error.");
    assert(ownShipment.label_url === undefined, "RPC must not return label_url.");

    const { data: otherShipment, error: otherShipmentError } = await shipOther
      .rpc("get_own_order_shipment", { p_order: shipOrderId })
      .maybeSingle();
    assert(!otherShipmentError, otherShipmentError?.message ?? "Non-owner get_own_order_shipment should not error.");
    assert(otherShipment == null, "Non-owner must receive no shipment row.");

    const guestShipClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const anonShip = await guestShipClient.rpc("get_own_order_shipment", { p_order: shipOrderId });
    assert(anonShip.error, "Anonymous get_own_order_shipment must be denied.");
    const anonShipMsg = String(anonShip.error.message).toLowerCase();
    assert(
      anonShipMsg.includes("permission") || anonShipMsg.includes("denied") || anonShipMsg.includes("not granted"),
      `Anon ship RPC message unexpected: ${anonShip.error.message}`,
    );
    const anonShipExec = pgScalar(`
      SELECT has_function_privilege('anon', 'public.get_own_order_shipment(uuid)', 'EXECUTE')::text
    `);
    assert(anonShipExec === "f" || anonShipExec === "false", `anon must not EXECUTE get_own_order_shipment, saw '${anonShipExec}'.`);
    const publicShipExec = pgScalar(`
      SELECT has_function_privilege('public', 'public.get_own_order_shipment(uuid)', 'EXECUTE')::text
    `);
    assert(
      publicShipExec === "f" || publicShipExec === "false",
      `PUBLIC must not EXECUTE get_own_order_shipment, saw '${publicShipExec}'.`,
    );

    const { data: directShipRows, error: directShipError } = await shipOwner
      .from("shipments")
      .select("id, status, courier, awb, last_error, label_url")
      .eq("order_id", shipOrderId);
    assert(!directShipError || (directShipRows ?? []).length === 0, directShipError?.message ?? "Direct shipments select unexpected error shape.");
    assert((directShipRows ?? []).length === 0, "Customer must not read shipments rows under shipments_admin RLS.");
  } finally {
    await admin.from("shipments").delete().eq("order_id", shipOrderId);
    execFileSync(
      "psql",
      [
        resolveDbUrl(),
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        `ALTER TABLE public.shipments ADD CONSTRAINT ${shipOrderIdUnique} UNIQUE (order_id);`,
      ],
      { encoding: "utf8" },
    );
    restoredShipOrderUnique = true;
  }
  assert(restoredShipOrderUnique, "shipments.order_id unique constraint was not restored.");
  await admin.from("orders").update({ status: "cancelled" }).eq("id", shipOrderId);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);

  // Exactly one cancel_order(uuid) signature (no overload left)
  const dbUrl = resolveDbUrl();
  const cancelCount = execFileSync(
    "psql",
    [dbUrl, "-v", "ON_ERROR_STOP=1", "-tAc",
      "SELECT COUNT(*) FROM pg_proc WHERE proname = 'cancel_order' AND pronamespace = 'public'::regnamespace;"],
    { encoding: "utf8" },
  ).trim();
  assert(cancelCount === "1", `Expected exactly one public.cancel_order, found ${cancelCount}.`);
  const cancelArgs = execFileSync(
    "psql",
    [dbUrl, "-v", "ON_ERROR_STOP=1", "-tAc",
      "SELECT pg_get_function_identity_arguments(oid) FROM pg_proc WHERE proname = 'cancel_order' AND pronamespace = 'public'::regnamespace;"],
    { encoding: "utf8" },
  ).trim();
  assert(cancelArgs === "p_order uuid" || cancelArgs === "uuid", `Unexpected cancel_order args: ${cancelArgs}`);

  // Phase 2 PR3: expire_stale_orders covers failed+placed; paid never expires; grants stay service_role-only.
  // Fresh fixture user so place_order's rate limit on the primary buyer is not hit.
  const p2ExpiryEmail = `p2expiry.${stamp}@earthhitta.test`;
  const p2ExpiryPassword = "ritual-test-pass";
  const { data: p2ExpiryAuth, error: p2ExpiryAuthError } = await admin.auth.admin.createUser({
    email: p2ExpiryEmail,
    password: p2ExpiryPassword,
    email_confirm: true,
    user_metadata: { full_name: "P2 Expiry Fixture" },
  });
  assert(!p2ExpiryAuthError && p2ExpiryAuth.user, p2ExpiryAuthError?.message ?? "Could not create p2 expiry fixture user.");
  created.push(p2ExpiryAuth.user.id);

  const p2ExpiryBuyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: p2ExpirySignInError } = await p2ExpiryBuyer.auth.signInWithPassword({
    email: p2ExpiryEmail,
    password: p2ExpiryPassword,
  });
  assert(!p2ExpirySignInError, p2ExpirySignInError?.message ?? "p2 expiry fixture sign-in failed.");
  const { data: p2ExpiryCart, error: p2ExpiryCartError } = await p2ExpiryBuyer
    .from("carts")
    .select("id")
    .eq("user_id", p2ExpiryAuth.user.id)
    .single();
  assert(!p2ExpiryCartError && p2ExpiryCart, p2ExpiryCartError?.message ?? "p2 expiry fixture cart missing.");

  // Mindful Herbal Tea is 3200 paise; qty 7 → 22400 paise meets the ₹199 (19900) minimum.
  // Hold enough stock for concurrent P2 fixtures that stay placed (young/paid/race).
  const p2ExpiryLineQty = 7;
  await admin.from("products").update({ stock: Math.max(startingStock, 80) }).eq("id", productId);

  async function placeP2ExpiryOrder(keySuffix, quantity = p2ExpiryLineQty) {
    assert(
      quantity * 3200 >= 19900,
      `p2 expiry fixture qty ${quantity} is below the ₹199 minimum for Mindful Herbal Tea.`,
    );
    await admin.from("order_attempts").delete().eq("user_id", p2ExpiryAuth.user.id);
    await p2ExpiryBuyer.from("cart_items").delete().eq("cart_id", p2ExpiryCart.id);
    await p2ExpiryBuyer.from("cart_items").insert({
      cart_id: p2ExpiryCart.id,
      product_id: productId,
      quantity,
    });
    const { data: id, error } = await p2ExpiryBuyer.rpc("place_order", {
      ...address,
      p_phone: "9000000091",
      p_idempotency_key: `p2-pr3-${stamp}-${keySuffix}`,
    });
    assert(!error && id, error?.message ?? `Could not place p2 expiry order ${keySuffix}.`);
    return id;
  }

  function minutesAgoIso(minutes) {
    return new Date(Date.now() - minutes * 60 * 1000).toISOString();
  }

  // 1. failed + placed, older than 30 min → expired, stock +qty once; second run no-op
  const failedOldQty = p2ExpiryLineQty;
  const failedOldId = await placeP2ExpiryOrder("failed-old", failedOldQty);
  await admin.from("orders").update({ payment_status: "failed", created_at: minutesAgoIso(31) }).eq("id", failedOldId);
  const { data: stockBeforeFailedOld } = await admin.from("products").select("stock").eq("id", productId).single();
  const { error: expireFailedOldError } = await admin.rpc("expire_stale_orders");
  assert(!expireFailedOldError, expireFailedOldError?.message ?? "expire_stale_orders failed for failed-old.");
  const { data: failedOldRow } = await admin
    .from("orders")
    .select("status, payment_status, expired_at")
    .eq("id", failedOldId)
    .single();
  assert(failedOldRow?.status === "expired", `failed-old should be expired, got ${failedOldRow?.status}.`);
  assert(failedOldRow?.payment_status === "failed", `failed-old payment should stay failed, got ${failedOldRow?.payment_status}.`);
  assert(failedOldRow?.expired_at, "failed-old should set expired_at.");
  const { data: stockAfterFailedOld } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterFailedOld.stock === stockBeforeFailedOld.stock + failedOldQty,
    `failed-old stock should rise by ${failedOldQty}, was ${stockBeforeFailedOld.stock}, now ${stockAfterFailedOld.stock}.`,
  );
  const { error: expireFailedOldAgainError } = await admin.rpc("expire_stale_orders");
  assert(!expireFailedOldAgainError, expireFailedOldAgainError?.message ?? "Second expire for failed-old failed.");
  const { data: failedOldRowAgain } = await admin
    .from("orders")
    .select("status, payment_status, expired_at")
    .eq("id", failedOldId)
    .single();
  assert(failedOldRowAgain?.status === "expired", `failed-old second run status ${failedOldRowAgain?.status}.`);
  assert(failedOldRowAgain?.payment_status === "failed", `failed-old second run payment ${failedOldRowAgain?.payment_status}.`);
  assert(failedOldRowAgain?.expired_at === failedOldRow.expired_at, "failed-old expired_at changed on second run.");
  const { data: stockAfterFailedOldAgain } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterFailedOldAgain.stock === stockAfterFailedOld.stock,
    `failed-old second run changed stock from ${stockAfterFailedOld.stock} to ${stockAfterFailedOldAgain.stock}.`,
  );

  // 2. failed + placed, younger than 30 min → untouched, stock still held
  const failedYoungQty = p2ExpiryLineQty;
  const failedYoungId = await placeP2ExpiryOrder("failed-young", failedYoungQty);
  await admin.from("orders").update({ payment_status: "failed", created_at: minutesAgoIso(10) }).eq("id", failedYoungId);
  const { data: stockBeforeFailedYoung } = await admin.from("products").select("stock").eq("id", productId).single();
  const { error: expireFailedYoungError } = await admin.rpc("expire_stale_orders");
  assert(!expireFailedYoungError, expireFailedYoungError?.message ?? "expire_stale_orders failed for failed-young.");
  const { data: failedYoungRow } = await admin
    .from("orders")
    .select("status, payment_status, expired_at")
    .eq("id", failedYoungId)
    .single();
  assert(failedYoungRow?.status === "placed", `failed-young should stay placed, got ${failedYoungRow?.status}.`);
  assert(failedYoungRow?.payment_status === "failed", `failed-young payment ${failedYoungRow?.payment_status}.`);
  assert(failedYoungRow?.expired_at == null, "failed-young should not set expired_at.");
  const { data: stockAfterFailedYoung } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterFailedYoung.stock === stockBeforeFailedYoung.stock,
    `failed-young should keep stock held, was ${stockBeforeFailedYoung.stock}, now ${stockAfterFailedYoung.stock}.`,
  );

  // 3. unpaid + placed, older than 30 min → still expires with stock restored (regression)
  const unpaidOldQty = p2ExpiryLineQty;
  const unpaidOldId = await placeP2ExpiryOrder("unpaid-old", unpaidOldQty);
  await admin.from("orders").update({ created_at: minutesAgoIso(31) }).eq("id", unpaidOldId);
  const { data: stockBeforeUnpaidOld } = await admin.from("products").select("stock").eq("id", productId).single();
  const { error: expireUnpaidOldError } = await admin.rpc("expire_stale_orders");
  assert(!expireUnpaidOldError, expireUnpaidOldError?.message ?? "expire_stale_orders failed for unpaid-old.");
  const { data: unpaidOldRow } = await admin
    .from("orders")
    .select("status, payment_status")
    .eq("id", unpaidOldId)
    .single();
  assert(unpaidOldRow?.status === "expired", `unpaid-old should be expired, got ${unpaidOldRow?.status}.`);
  assert(unpaidOldRow?.payment_status === "unpaid", `unpaid-old payment ${unpaidOldRow?.payment_status}.`);
  const { data: stockAfterUnpaidOld } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterUnpaidOld.stock === stockBeforeUnpaidOld.stock + unpaidOldQty,
    `unpaid-old stock should rise by ${unpaidOldQty}, was ${stockBeforeUnpaidOld.stock}, now ${stockAfterUnpaidOld.stock}.`,
  );

  // 4. paid + placed, older than 30 min → never touched
  const paidOldQty = p2ExpiryLineQty;
  const paidOldId = await placeP2ExpiryOrder("paid-old", paidOldQty);
  await admin
    .from("orders")
    .update({ payment_status: "paid", created_at: minutesAgoIso(45) })
    .eq("id", paidOldId);
  const { data: stockBeforePaidOld } = await admin.from("products").select("stock").eq("id", productId).single();
  const { error: expirePaidOldError } = await admin.rpc("expire_stale_orders");
  assert(!expirePaidOldError, expirePaidOldError?.message ?? "expire_stale_orders failed for paid-old.");
  const { data: paidOldRow } = await admin
    .from("orders")
    .select("status, payment_status, expired_at")
    .eq("id", paidOldId)
    .single();
  assert(paidOldRow?.status === "placed", `paid-old should stay placed, got ${paidOldRow?.status}.`);
  assert(paidOldRow?.payment_status === "paid", `paid-old payment ${paidOldRow?.payment_status}.`);
  assert(paidOldRow?.expired_at == null, "paid-old must not set expired_at.");
  const { data: stockAfterPaidOld } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterPaidOld.stock === stockBeforePaidOld.stock,
    `paid-old stock changed from ${stockBeforePaidOld.stock} to ${stockAfterPaidOld.stock}.`,
  );

  // 5. failed → captured while still placed and under 30 min → paid, not expired later; shipment enqueue still happens
  const retryQty = p2ExpiryLineQty;
  const retryId = await placeP2ExpiryOrder("failed-then-paid", retryQty);
  const retryRazorpayOrderId = `order_p2pr3_retry_${stamp}`;
  await admin
    .from("orders")
    .update({
      payment_status: "failed",
      razorpay_order_id: retryRazorpayOrderId,
      created_at: minutesAgoIso(5),
    })
    .eq("id", retryId);
  // Same predicates as app/api/razorpay/webhook/route.ts capture update.
  const { data: captureRow, error: captureError } = await admin
    .from("orders")
    .update({ payment_status: "paid", razorpay_payment_id: `pay_p2pr3_retry_${stamp}` })
    .eq("razorpay_order_id", retryRazorpayOrderId)
    .neq("payment_status", "paid")
    .eq("status", "placed")
    .select("id")
    .maybeSingle();
  assert(!captureError && captureRow?.id === retryId, captureError?.message ?? "failed→paid capture update failed.");
  // Smallest enqueue unit used by the webhook after capture.
  const { error: shipmentUpsertError } = await admin.from("shipments").upsert(
    {
      order_id: retryId,
      provider: "shiprocket",
      status: "queued",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "order_id" },
  );
  assert(!shipmentUpsertError, shipmentUpsertError?.message ?? "shipment upsert after capture failed.");
  const { error: enqueueJobError } = await admin.rpc("enqueue_ops_job", {
    p_kind: "book_shipment",
    p_payload: { orderId: retryId },
  });
  assert(!enqueueJobError, enqueueJobError?.message ?? "enqueue_ops_job after capture failed.");
  await admin.from("orders").update({ created_at: minutesAgoIso(45) }).eq("id", retryId);
  const { data: stockBeforeRetryExpire } = await admin.from("products").select("stock").eq("id", productId).single();
  const { error: expireRetryError } = await admin.rpc("expire_stale_orders");
  assert(!expireRetryError, expireRetryError?.message ?? "expire_stale_orders failed for failed-then-paid.");
  const { data: retryRow } = await admin
    .from("orders")
    .select("status, payment_status, expired_at")
    .eq("id", retryId)
    .single();
  assert(retryRow?.status === "placed", `failed-then-paid should stay placed, got ${retryRow?.status}.`);
  assert(retryRow?.payment_status === "paid", `failed-then-paid payment ${retryRow?.payment_status}.`);
  assert(retryRow?.expired_at == null, "failed-then-paid must not expire after capture.");
  const { data: stockAfterRetryExpire } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterRetryExpire.stock === stockBeforeRetryExpire.stock,
    `failed-then-paid expire changed stock from ${stockBeforeRetryExpire.stock} to ${stockAfterRetryExpire.stock}.`,
  );
  const { data: retryShipment } = await admin
    .from("shipments")
    .select("status")
    .eq("order_id", retryId)
    .single();
  assert(retryShipment?.status === "queued", `capture should leave shipment queued, got ${retryShipment?.status}.`);
  const { data: retryJobs, error: retryJobsError } = await admin
    .from("ops_jobs")
    .select("id, kind, payload")
    .eq("kind", "book_shipment")
    .contains("payload", { orderId: retryId });
  assert(!retryJobsError, retryJobsError?.message ?? "ops_jobs lookup after capture failed.");
  assert((retryJobs ?? []).length >= 1, "capture path should enqueue book_shipment.");

  // 1b. 2+ expired orders (failed and unpaid) sharing one product → stock += sum(qty) once
  const sharedFailedQty = p2ExpiryLineQty;
  const sharedUnpaidQty = 8;
  const sharedFailedId = await placeP2ExpiryOrder("shared-failed", sharedFailedQty);
  const sharedUnpaidId = await placeP2ExpiryOrder("shared-unpaid", sharedUnpaidQty);
  await admin
    .from("orders")
    .update({ payment_status: "failed", created_at: minutesAgoIso(40) })
    .eq("id", sharedFailedId);
  await admin.from("orders").update({ created_at: minutesAgoIso(40) }).eq("id", sharedUnpaidId);
  const { data: stockBeforeShared } = await admin.from("products").select("stock").eq("id", productId).single();
  const { error: expireSharedError } = await admin.rpc("expire_stale_orders");
  assert(!expireSharedError, expireSharedError?.message ?? "expire_stale_orders failed for shared-product orders.");
  const { data: sharedFailedRow } = await admin.from("orders").select("status").eq("id", sharedFailedId).single();
  const { data: sharedUnpaidRow } = await admin.from("orders").select("status").eq("id", sharedUnpaidId).single();
  assert(sharedFailedRow?.status === "expired", `shared-failed should be expired, got ${sharedFailedRow?.status}.`);
  assert(sharedUnpaidRow?.status === "expired", `shared-unpaid should be expired, got ${sharedUnpaidRow?.status}.`);
  const sharedSum = sharedFailedQty + sharedUnpaidQty;
  const { data: stockAfterShared } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterShared.stock === stockBeforeShared.stock + sharedSum,
    `shared-product stock should rise by ${sharedSum} (sum of line qtys), was ${stockBeforeShared.stock}, now ${stockAfterShared.stock}.`,
  );
  const { error: expireSharedAgainError } = await admin.rpc("expire_stale_orders");
  assert(!expireSharedAgainError, expireSharedAgainError?.message ?? "Second expire for shared-product orders failed.");
  const { data: sharedFailedAgain } = await admin.from("orders").select("status").eq("id", sharedFailedId).single();
  const { data: sharedUnpaidAgain } = await admin.from("orders").select("status").eq("id", sharedUnpaidId).single();
  assert(sharedFailedAgain?.status === "expired", `shared-failed second run status ${sharedFailedAgain?.status}.`);
  assert(sharedUnpaidAgain?.status === "expired", `shared-unpaid second run status ${sharedUnpaidAgain?.status}.`);
  const { data: stockAfterSharedAgain } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterSharedAgain.stock === stockAfterShared.stock,
    `shared-product second run changed stock from ${stockAfterShared.stock} to ${stockAfterSharedAgain.stock}.`,
  );

  // 6. race: already paid cannot be expired even if backdated
  const raceQty = p2ExpiryLineQty;
  const raceId = await placeP2ExpiryOrder("race-paid", raceQty);
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", raceId);
  await admin.from("orders").update({ created_at: minutesAgoIso(60) }).eq("id", raceId);
  const { data: stockBeforeRace } = await admin.from("products").select("stock").eq("id", productId).single();
  const { data: raceBefore } = await admin
    .from("orders")
    .select("status, payment_status, expired_at")
    .eq("id", raceId)
    .single();
  const { error: expireRaceError } = await admin.rpc("expire_stale_orders");
  assert(!expireRaceError, expireRaceError?.message ?? "expire_stale_orders failed for race-paid.");
  const { data: raceAfter } = await admin
    .from("orders")
    .select("status, payment_status, expired_at")
    .eq("id", raceId)
    .single();
  assert(raceAfter?.status === "placed", `race-paid status changed to ${raceAfter?.status}.`);
  assert(raceAfter?.payment_status === "paid", `race-paid payment ${raceAfter?.payment_status}.`);
  assert(raceAfter?.expired_at == null, "race-paid must not set expired_at.");
  assert(raceBefore?.status === raceAfter?.status, "race-paid status drifted.");
  const { data: stockAfterRace } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterRace.stock === stockBeforeRace.stock,
    `race-paid stock changed from ${stockBeforeRace.stock} to ${stockAfterRace.stock}.`,
  );

  // 8. expire_stale_orders callable only by service_role
  const anonExpireClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonExpire = await anonExpireClient.rpc("expire_stale_orders");
  assert(anonExpire.error, "anon must not execute expire_stale_orders.");
  assert(
    /permission denied|not granted|403|42501/i.test(String(anonExpire.error.message)),
    `anon expire error should be permission denied, got: ${anonExpire.error.message}`,
  );
  const authExpire = await p2ExpiryBuyer.rpc("expire_stale_orders");
  assert(authExpire.error, "authenticated must not execute expire_stale_orders.");
  assert(
    /permission denied|not granted|403|42501/i.test(String(authExpire.error.message)),
    `authenticated expire error should be permission denied, got: ${authExpire.error.message}`,
  );
  const serviceExpire = await admin.rpc("expire_stale_orders");
  assert(!serviceExpire.error, serviceExpire.error?.message ?? "service_role expire_stale_orders failed.");

  // Cleanup p2 expiry fixtures (orders cascade; restore stock to starting baseline later in finally).
  // 3B.4 expire_stale_orders may have enqueued order:{id}:expired rows for these fixtures.
  const p2ExpiryOrderIds = [
    failedOldId,
    failedYoungId,
    unpaidOldId,
    paidOldId,
    sharedFailedId,
    sharedUnpaidId,
    retryId,
    raceId,
  ];
  await admin.from("email_outbox").delete().in("order_id", p2ExpiryOrderIds);
  await admin.from("ops_jobs").delete().contains("payload", { orderId: retryId });
  await admin.from("shipments").delete().eq("order_id", retryId);
  await admin.from("orders").delete().in("id", p2ExpiryOrderIds);
  await p2ExpiryBuyer.from("cart_items").delete().eq("cart_id", p2ExpiryCart.id);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);

  // Storage bucket product-images: declared by migration, public read, 5 MB, MIME allow-list.
  const { data: imageBucket, error: imageBucketError } = await admin.storage.getBucket("product-images");
  assert(!imageBucketError && imageBucket, imageBucketError?.message ?? "product-images bucket is missing.");
  assert(imageBucket.public === true, `product-images should be public, saw public=${imageBucket.public}.`);
  assert(
    Number(imageBucket.file_size_limit) === 5242880,
    `product-images file_size_limit should be 5242880, saw ${imageBucket.file_size_limit}.`,
  );
  const allowedMimes = [...(imageBucket.allowed_mime_types ?? [])].sort();
  assert(
    JSON.stringify(allowedMimes) === JSON.stringify(["image/avif", "image/jpeg", "image/png", "image/webp"]),
    `product-images MIME allow-list should be jpeg/png/webp/avif, saw ${JSON.stringify(imageBucket.allowed_mime_types)}.`,
  );

  const tinyPng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const tinyPngAlt = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  const productObjectPath = `products/rls-probe-${stamp}.png`;
  const journalObjectPath = `journal/rls-probe-${stamp}.png`;
  const anonVisitor = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });

  const anonInsert = await anonVisitor.storage.from("product-images").upload(productObjectPath, tinyPng, {
    contentType: "image/png",
    upsert: false,
  });
  assert(anonInsert.error, "Anonymous visitors should not insert into product-images.");

  const customerInsert = await buyer.storage.from("product-images").upload(productObjectPath, tinyPng, {
    contentType: "image/png",
    upsert: false,
  });
  assert(customerInsert.error, "A non-admin customer should not insert into product-images.");

  const adminInsert = await other.storage.from("product-images").upload(productObjectPath, tinyPng, {
    contentType: "image/png",
    upsert: false,
  });
  assert(!adminInsert.error, `Admin should insert into product-images: ${adminInsert.error?.message}`);

  // Admin-only SELECT (migration 20261216193400): desk can list/download. Listing is what
  // 93245/93400 lock down for anon/customers. The bucket is public on purpose: objects can be
  // read by key (public URL / Storage GET) without SELECT; only listing storage.objects is gated.
  const probeName = `rls-probe-${stamp}.png`;
  const adminList = await other.storage.from("product-images").list("products", { search: probeName });
  assert(
    !adminList.error && (adminList.data ?? []).some((row) => row.name === probeName),
    `Admin should list product-images keys via Storage API: ${adminList.error?.message ?? "object missing from list"}.`,
  );
  const adminSelect = await other.storage.from("product-images").download(productObjectPath);
  assert(!adminSelect.error && adminSelect.data, `Admin should select/download product-images objects: ${adminSelect.error?.message}`);

  const customerList = await buyer.storage.from("product-images").list("products", { search: probeName });
  assert(
    customerList.error || !(customerList.data ?? []).some((row) => row.name === probeName),
    "A non-admin customer should not list product-images keys via Storage API.",
  );

  // Public-bucket design: customer and anon can download by key (same bytes as upload). Listing stays denied.
  const customerDownload = await buyer.storage.from("product-images").download(productObjectPath);
  assert(!customerDownload.error && customerDownload.data, `Customer should download public product-images by key: ${customerDownload.error?.message}`);
  {
    const bytes = Buffer.from(await customerDownload.data.arrayBuffer());
    assert(bytes.equals(tinyPng), `Customer download bytes should match the uploaded PNG (${bytes.length} vs ${tinyPng.length}).`);
    const type = customerDownload.data.type;
    assert(!type || type === "image/png" || type === "application/octet-stream", `Customer download content-type unexpected: ${type}`);
  }
  const anonDownload = await anonVisitor.storage.from("product-images").download(productObjectPath);
  assert(!anonDownload.error && anonDownload.data, `Anon should download public product-images by key: ${anonDownload.error?.message}`);
  {
    const bytes = Buffer.from(await anonDownload.data.arrayBuffer());
    assert(bytes.equals(tinyPng), `Anon download bytes should match the uploaded PNG (${bytes.length} vs ${tinyPng.length}).`);
    const type = anonDownload.data.type;
    assert(!type || type === "image/png" || type === "application/octet-stream", `Anon download content-type unexpected: ${type}`);
  }

  // Public bucket URLs work without a world-readable storage.objects SELECT policy.
  const publicProductUrl = `${url.replace(/\/$/, "")}/storage/v1/object/public/product-images/${productObjectPath}`;
  const anonPublicRead = await fetch(publicProductUrl);
  assert(anonPublicRead.ok, `Public URL should serve product-images objects, got ${anonPublicRead.status}.`);

  const customerPublicRead = await fetch(publicProductUrl, {
    headers: { Authorization: `Bearer ${(await buyer.auth.getSession()).data.session?.access_token ?? anon}` },
  });
  assert(customerPublicRead.ok, `Authenticated non-admin should fetch public product-images URL, got ${customerPublicRead.status}.`);

  const listDenied = await anonVisitor.storage.from("product-images").list("products", { search: probeName });
  assert(listDenied.error || !(listDenied.data ?? []).some((row) => row.name === probeName), "Anon should not list product-images keys via Storage API.");
  const customerStorageUpdate = await buyer.storage.from("product-images").update(productObjectPath, tinyPngAlt, {
    contentType: "image/png",
  });
  assert(customerStorageUpdate.error, "A non-admin customer should not update product-images objects.");

  const anonUpdate = await anonVisitor.storage.from("product-images").update(productObjectPath, tinyPngAlt, {
    contentType: "image/png",
  });
  assert(anonUpdate.error, "Anonymous visitors should not update product-images objects.");

  const adminUpdateObject = await other.storage.from("product-images").update(productObjectPath, tinyPngAlt, {
    contentType: "image/png",
  });
  assert(!adminUpdateObject.error, `Admin should update product-images objects: ${adminUpdateObject.error?.message}`);

  const customerRemove = await buyer.storage.from("product-images").remove([productObjectPath]);
  const { data: stillPresentAfterCustomer } = await admin.storage.from("product-images").download(productObjectPath);
  assert(
    customerRemove.error || stillPresentAfterCustomer,
    "A non-admin customer should not delete product-images objects.",
  );

  const anonRemove = await anonVisitor.storage.from("product-images").remove([productObjectPath]);
  const { data: stillPresentAfterAnon } = await admin.storage.from("product-images").download(productObjectPath);
  assert(anonRemove.error || stillPresentAfterAnon, "Anonymous visitors should not delete product-images objects.");

  const adminRemove = await other.storage.from("product-images").remove([productObjectPath]);
  assert(!adminRemove.error, `Admin should delete product-images objects: ${adminRemove.error?.message}`);
  const { data: goneAfterAdmin, error: goneError } = await admin.storage.from("product-images").download(productObjectPath);
  assert(goneError || !goneAfterAdmin, "Admin delete left the product-images object in place.");

  // Journal uploads share the same bucket and the same RLS rules.
  const journalInsert = await other.storage.from("product-images").upload(journalObjectPath, tinyPng, {
    contentType: "image/png",
    upsert: false,
  });
  assert(!journalInsert.error, `Admin should insert journal objects into product-images: ${journalInsert.error?.message}`);
  const journalCustomerInsert = await buyer.storage
    .from("product-images")
    .upload(`journal/blocked-${stamp}.png`, tinyPng, { contentType: "image/png", upsert: false });
  assert(journalCustomerInsert.error, "A non-admin customer should not insert journal objects into product-images.");
  const publicJournalUrl = `${url.replace(/\/$/, "")}/storage/v1/object/public/product-images/${journalObjectPath}`;
  const journalAnonPublicRead = await fetch(publicJournalUrl);
  assert(journalAnonPublicRead.ok, `Public URL should serve journal objects in product-images, got ${journalAnonPublicRead.status}.`);
  const journalCustomerRemove = await buyer.storage.from("product-images").remove([journalObjectPath]);
  const { data: journalStillThere } = await admin.storage.from("product-images").download(journalObjectPath);
  assert(
    journalCustomerRemove.error || journalStillThere,
    "A non-admin customer should not delete journal objects in product-images.",
  );
  const journalAdminRemove = await other.storage.from("product-images").remove([journalObjectPath]);
  assert(!journalAdminRemove.error, `Admin should delete journal objects in product-images: ${journalAdminRemove.error?.message}`);

  // Bucket-level limits (file_size_limit + allowed_mime_types) apply even to admins.
  const oversizePath = `products/oversize-${stamp}.png`;
  const gifPath = `products/bad-mime-${stamp}.gif`;
  const plainPath = `products/bad-plain-${stamp}.txt`;
  const oversizeBytes = Buffer.alloc(5 * 1024 * 1024 + 1, 1);
  const oversizeUpload = await other.storage.from("product-images").upload(oversizePath, oversizeBytes, {
    contentType: "image/png",
    upsert: false,
  });
  assert(oversizeUpload.error, "Admin upload over 5 MB should be rejected by the bucket file_size_limit.");
  {
    const status = Number(oversizeUpload.error.statusCode ?? oversizeUpload.error.status ?? 0);
    const message = String(oversizeUpload.error.message ?? "");
    assert(
      status === 413 || /size|exceed|payload|large/i.test(message),
      `Oversize reject should cite size/413, saw status=${status} message=${message}`,
    );
  }
  const gifUpload = await other.storage.from("product-images").upload(gifPath, tinyPng, {
    contentType: "image/gif",
    upsert: false,
  });
  assert(gifUpload.error, "Admin upload with image/gif should be rejected by the bucket MIME allow-list.");
  {
    const message = String(gifUpload.error.message ?? "");
    assert(/mime|type|not supported|allowed/i.test(message), `GIF reject should cite MIME/type, saw message=${message}`);
  }
  const plainUpload = await other.storage.from("product-images").upload(plainPath, Buffer.from("not an image"), {
    contentType: "text/plain",
    upsert: false,
  });
  assert(plainUpload.error, "Admin upload with text/plain should be rejected by the bucket MIME allow-list.");
  {
    const message = String(plainUpload.error.message ?? "");
    assert(/mime|type|not supported|allowed/i.test(message), `text/plain reject should cite MIME/type, saw message=${message}`);
  }


  // Phase 3 PR 3D.2: verified-buyer reviews — submit_review / list_reviews / delete_review.
  // Match functions via regprocedure so timestamptz args never compare as identity text.
  const submitReviewFn = "public.submit_review(uuid, integer, text, text)";
  const listReviewsFn = "public.list_reviews(uuid, integer)";
  const deleteReviewFn = "public.delete_review(uuid)";

  assert(
    pgScalar(`
      SELECT COUNT(*)::text
      FROM pg_proc
      WHERE proname = 'submit_review'
        AND pronamespace = 'public'::regnamespace
    `) === "1",
    "Expected exactly one public.submit_review overload.",
  );
  assert(
    pgScalar(`
      SELECT COUNT(*)::text
      FROM pg_proc
      WHERE proname = 'list_reviews'
        AND pronamespace = 'public'::regnamespace
    `) === "1",
    "Expected exactly one public.list_reviews overload.",
  );
  assert(
    pgScalar(`
      SELECT COUNT(*)::text
      FROM pg_proc
      WHERE proname = 'delete_review'
        AND pronamespace = 'public'::regnamespace
    `) === "1",
    "Expected exactly one public.delete_review overload.",
  );

  for (const [label, fnSignature] of [
    ["submit_review", submitReviewFn],
    ["list_reviews", listReviewsFn],
    ["delete_review", deleteReviewFn],
  ]) {
    const prosecdef = pgScalar(`
      SELECT prosecdef::text
      FROM pg_proc
      WHERE oid = '${fnSignature}'::regprocedure
    `);
    assert(
      prosecdef === "t" || prosecdef === "true",
      `${label} must be SECURITY DEFINER, saw '${prosecdef}'.`,
    );
    const searchPath = pgScalar(`
      SELECT coalesce(array_to_string(proconfig, ','), '')
      FROM pg_proc
      WHERE oid = '${fnSignature}'::regprocedure
    `);
    assert(
      searchPath.toLowerCase().includes("search_path=public") ||
        searchPath.toLowerCase().includes("search_path = public"),
      `${label} must pin search_path, saw '${searchPath}'.`,
    );
    const publicExec = pgScalar(`
      SELECT has_function_privilege('public', '${fnSignature}', 'EXECUTE')::text
    `);
    assert(
      publicExec === "f" || publicExec === "false",
      `PUBLIC must not EXECUTE ${label}, saw '${publicExec}'.`,
    );
  }

  const submitAnonExec = pgScalar(`SELECT has_function_privilege('anon', '${submitReviewFn}', 'EXECUTE')::text`);
  assert(
    submitAnonExec === "f" || submitAnonExec === "false",
    `anon must not EXECUTE submit_review, saw '${submitAnonExec}'.`,
  );
  const submitAuthExec = pgScalar(`SELECT has_function_privilege('authenticated', '${submitReviewFn}', 'EXECUTE')::text`);
  assert(
    submitAuthExec === "t" || submitAuthExec === "true",
    `authenticated must EXECUTE submit_review, saw '${submitAuthExec}'.`,
  );
  const listAnonExec = pgScalar(`SELECT has_function_privilege('anon', '${listReviewsFn}', 'EXECUTE')::text`);
  assert(
    listAnonExec === "t" || listAnonExec === "true",
    `anon must EXECUTE list_reviews, saw '${listAnonExec}'.`,
  );
  const listAuthExec = pgScalar(`SELECT has_function_privilege('authenticated', '${listReviewsFn}', 'EXECUTE')::text`);
  assert(
    listAuthExec === "t" || listAuthExec === "true",
    `authenticated must EXECUTE list_reviews, saw '${listAuthExec}'.`,
  );
  const deleteAnonExec = pgScalar(`SELECT has_function_privilege('anon', '${deleteReviewFn}', 'EXECUTE')::text`);
  assert(
    deleteAnonExec === "f" || deleteAnonExec === "false",
    `anon must not EXECUTE delete_review, saw '${deleteAnonExec}'.`,
  );
  const deleteAuthExec = pgScalar(`SELECT has_function_privilege('authenticated', '${deleteReviewFn}', 'EXECUTE')::text`);
  assert(
    deleteAuthExec === "t" || deleteAuthExec === "true",
    `authenticated must EXECUTE delete_review, saw '${deleteAuthExec}'.`,
  );

  // Fresh buyer with no prior paid non-cancelled order so unpaid/expired/cancelled checks are not masked.
  const reviewEmail = `review.${stamp}@earthhitta.test`;
  const { data: reviewAuth, error: reviewAuthError } = await admin.auth.admin.createUser({
    email: reviewEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Review Fixture" },
  });
  assert(!reviewAuthError && reviewAuth?.user, reviewAuthError?.message ?? "Could not create review fixture buyer.");
  created.push(reviewAuth.user.id);
  const reviewBuyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const reviewSignIn = await reviewBuyer.auth.signInWithPassword({ email: reviewEmail, password });
  assert(!reviewSignIn.error, reviewSignIn.error?.message ?? "Review fixture buyer could not sign in.");
  const { data: reviewCart, error: reviewCartError } = await reviewBuyer.from("carts").select("id").single();
  assert(!reviewCartError && reviewCart, "Review fixture buyer did not receive a bag.");
  const reviewAddress = { ...address, p_full_name: "Review Fixture" };
  const reviewRejectBody = "This note should never land without a paid non-cancelled order for the tin.";

  async function placeReviewFixtureOrder(keySuffix, phoneTail) {
    await admin.from("order_attempts").delete().eq("user_id", reviewAuth.user.id);
    await admin.from("products").update({ stock: Math.max(startingStock, 40) }).eq("id", productId);
    await reviewBuyer.from("cart_items").delete().eq("cart_id", reviewCart.id);
    await reviewBuyer.from("cart_items").insert({
      cart_id: reviewCart.id,
      product_id: productId,
      quantity: 7,
    });
    const { data: id, error } = await reviewBuyer.rpc("place_order", {
      ...reviewAddress,
      p_phone: `9000000${phoneTail}`,
      p_idempotency_key: `review-3d2-${stamp}-${keySuffix}`,
    });
    assert(!error && id, error?.message ?? `Could not place review fixture order ${keySuffix}.`);
    return id;
  }

  const unpaidReviewOrderId = await placeReviewFixtureOrder("unpaid", "201");
  const unpaidReject = await reviewBuyer.rpc("submit_review", {
    p_product: productId,
    p_rating: 5,
    p_body: reviewRejectBody,
    p_location: "Kochi",
  });
  assert(unpaidReject.error, "submit_review accepted an unpaid order.");
  assert(
    String(unpaidReject.error.message).includes("paid"),
    `Unpaid reject should mention paid, got: ${unpaidReject.error.message}`,
  );

  await admin
    .from("orders")
    .update({ created_at: minutesAgoIso(35) })
    .eq("id", unpaidReviewOrderId);
  const { data: expiredReviewCount, error: expireReviewError } = await admin.rpc("expire_stale_orders");
  assert(!expireReviewError, expireReviewError?.message ?? "expire_stale_orders failed for review fixture.");
  void expiredReviewCount;
  const { data: expiredReviewOrder } = await admin
    .from("orders")
    .select("status, payment_status")
    .eq("id", unpaidReviewOrderId)
    .single();
  assert(expiredReviewOrder?.status === "expired", `Review unpaid fixture should expire, got ${expiredReviewOrder?.status}.`);
  assert(
    expiredReviewOrder?.payment_status === "unpaid",
    `Expired review fixture payment should stay unpaid, got ${expiredReviewOrder?.payment_status}.`,
  );
  const expiredReject = await reviewBuyer.rpc("submit_review", {
    p_product: productId,
    p_rating: 5,
    p_body: reviewRejectBody,
    p_location: "Kochi",
  });
  assert(expiredReject.error, "submit_review accepted an expired unpaid order.");
  assert(
    String(expiredReject.error.message).includes("paid"),
    `Expired reject should mention paid, got: ${expiredReject.error.message}`,
  );

  const cancelledReviewOrderId = await placeReviewFixtureOrder("cancelled", "202");
  const { error: cancelReviewOrderError } = await reviewBuyer.rpc("cancel_order", {
    p_order: cancelledReviewOrderId,
  });
  assert(!cancelReviewOrderError, cancelReviewOrderError?.message ?? "Could not cancel review fixture order.");
  const { data: cancelledReviewOrder } = await admin
    .from("orders")
    .select("status, payment_status")
    .eq("id", cancelledReviewOrderId)
    .single();
  assert(cancelledReviewOrder?.status === "cancelled", `Cancel left status ${cancelledReviewOrder?.status}.`);
  const cancelledReject = await reviewBuyer.rpc("submit_review", {
    p_product: productId,
    p_rating: 5,
    p_body: reviewRejectBody,
    p_location: "Kochi",
  });
  assert(cancelledReject.error, "submit_review accepted a cancelled order.");
  assert(
    String(cancelledReject.error.message).includes("paid"),
    `Cancelled reject should mention paid, got: ${cancelledReject.error.message}`,
  );

  // Paid + cancelled must also be refused (payment_status paid alone is not enough).
  const paidCancelledReviewOrderId = await placeReviewFixtureOrder("paid-cancelled", "203");
  await admin
    .from("orders")
    .update({ payment_status: "paid", status: "cancelled" })
    .eq("id", paidCancelledReviewOrderId);
  const paidCancelledReject = await reviewBuyer.rpc("submit_review", {
    p_product: productId,
    p_rating: 5,
    p_body: reviewRejectBody,
    p_location: "Kochi",
  });
  assert(paidCancelledReject.error, "submit_review accepted a paid cancelled order.");
  assert(
    String(paidCancelledReject.error.message).includes("paid"),
    `Paid-cancelled reject should mention paid, got: ${paidCancelledReject.error.message}`,
  );

  const { data: paidEligibilityCheck } = await admin
    .from("orders")
    .select("id, status, payment_status")
    .eq("user_id", reviewAuth.user.id)
    .eq("payment_status", "paid")
    .neq("status", "cancelled");
  assert(
    (paidEligibilityCheck ?? []).length === 0,
    "Review fixture buyer unexpectedly has a paid non-cancelled order before the success path.",
  );

  const paidReviewOrderId = await placeReviewFixtureOrder("paid", "204");
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", paidReviewOrderId);
  const { data: paidReviewOrder } = await admin
    .from("orders")
    .select("status, payment_status")
    .eq("id", paidReviewOrderId)
    .single();
  assert(
    paidReviewOrder?.status === "placed" && paidReviewOrder?.payment_status === "paid",
    `Paid review fixture must stay placed/paid, saw ${paidReviewOrder?.status}/${paidReviewOrder?.payment_status}.`,
  );

  const reviewBody = "The tea settled the evening and the tin arrived warm from the kitchen.";
  const { data: reviewId, error: submitReviewError } = await reviewBuyer.rpc("submit_review", {
    p_product: productId,
    p_rating: 5,
    p_body: reviewBody,
    p_location: "Kochi",
  });
  assert(!submitReviewError && reviewId, submitReviewError?.message ?? "Paid buyer review was not submitted.");

  const duplicateReview = await reviewBuyer.rpc("submit_review", {
    p_product: productId,
    p_rating: 4,
    p_body: "A second review for the same tin must be refused by the one-review uniqueness rule.",
    p_location: "Kochi",
  });
  assert(duplicateReview.error, "submit_review allowed a second review for the same user and product.");
  assert(
    /unique|duplicate|already|product_reviews/i.test(String(duplicateReview.error.message)),
    `Duplicate review should cite uniqueness, got: ${duplicateReview.error.message}`,
  );

  const { data: ratingsBefore, error: ratingsBeforeError } = await reviewBuyer.rpc("review_rating_rows");
  assert(!ratingsBeforeError, ratingsBeforeError?.message ?? "review_rating_rows failed before delete.");
  const ratingCountBefore = (ratingsBefore ?? []).filter((row) => row.product_id === productId).length;
  assert(ratingCountBefore >= 1, "Storefront rating rows missed the new review.");

  const { data: listedVerified, error: listedVerifiedError } = await reviewBuyer.rpc("list_reviews", {
    p_product: productId,
    p_limit: 50,
  });
  assert(!listedVerifiedError, listedVerifiedError?.message ?? "list_reviews failed for verified buyer.");
  const verifiedListed = (listedVerified ?? []).find((row) => row.id === reviewId);
  assert(verifiedListed, "list_reviews did not include the paid buyer's review.");
  assert(
    verifiedListed.verified_buyer === true,
    `list_reviews verified_buyer should be true for a paid non-cancelled order, saw ${verifiedListed.verified_buyer}.`,
  );

  // Unverified path: service-role insert with no paid order → verified_buyer false.
  const unverifiedEmail = `review.unverified.${stamp}@earthhitta.test`;
  const { data: unverifiedAuth, error: unverifiedAuthError } = await admin.auth.admin.createUser({
    email: unverifiedEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Unverified Reviewer" },
  });
  assert(
    !unverifiedAuthError && unverifiedAuth?.user,
    unverifiedAuthError?.message ?? "Could not create unverified review fixture.",
  );
  created.push(unverifiedAuth.user.id);
  const { data: unverifiedReviewRow, error: unverifiedInsertError } = await admin
    .from("product_reviews")
    .insert({
      product_id: productId,
      user_id: unverifiedAuth.user.id,
      rating: 3,
      body: "Seeded desk row without a paid order so list_reviews can expose verified_buyer false.",
      location: "Goa",
    })
    .select("id")
    .single();
  assert(
    !unverifiedInsertError && unverifiedReviewRow?.id,
    unverifiedInsertError?.message ?? "Could not insert unverified review row.",
  );
  const { data: listedUnverified } = await reviewBuyer.rpc("list_reviews", {
    p_product: productId,
    p_limit: 50,
  });
  const unverifiedListed = (listedUnverified ?? []).find((row) => row.id === unverifiedReviewRow.id);
  assert(unverifiedListed, "list_reviews missed the unverified seeded review.");
  assert(
    unverifiedListed.verified_buyer === false,
    `list_reviews verified_buyer should be false without a paid order, saw ${unverifiedListed.verified_buyer}.`,
  );
  await admin.from("product_reviews").delete().eq("id", unverifiedReviewRow.id);

  // Reuse the suite-level stranger customer (already signed in); do not recreate.
  const forbiddenDelete = await stranger.rpc("delete_review", { p_review: reviewId });
  assert(forbiddenDelete.error, "Another customer deleted someone else's review.");

  const guest = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonDelete = await guest.rpc("delete_review", { p_review: reviewId });
  assert(anonDelete.error, "Anonymous visitor executed delete_review.");
  const { data: stillThereAfterAnon } = await admin.from("product_reviews").select("id").eq("id", reviewId).maybeSingle();
  assert(stillThereAfterAnon?.id === reviewId, "Anonymous delete_review removed the review row.");

  // Desk list path uses product_reviews select under RLS: admin sees all; others stay as before.
  const { data: adminDeskList, error: adminDeskError } = await other
    .from("product_reviews")
    .select("id, rating, body, user_id")
    .eq("id", reviewId);
  assert(
    !adminDeskError && (adminDeskList ?? []).some((row) => row.id === reviewId),
    adminDeskError?.message ?? "Admin could not list the review for the desk.",
  );
  const { data: ownerSeesOwn } = await reviewBuyer.from("product_reviews").select("id").eq("id", reviewId);
  assert((ownerSeesOwn ?? []).some((row) => row.id === reviewId), "Author lost select on their own review.");
  const { data: strangerHidden } = await stranger.from("product_reviews").select("id").eq("id", reviewId);
  assert((strangerHidden ?? []).length === 0, "RLS let a non-owner customer read another person's review.");
  const { data: anonReviews, error: anonReviewsError } = await guest.from("product_reviews").select("id");
  assert(anonReviewsError || (anonReviews ?? []).length === 0, "Anonymous visitors can select product_reviews.");

  const { data: listedBefore } = await reviewBuyer.rpc("list_reviews", { p_product: productId, p_limit: 50 });
  assert(
    (listedBefore ?? []).some((row) => row.id === reviewId),
    "list_reviews did not include the new review.",
  );

  const adminReviewDelete = await other.rpc("delete_review", { p_review: reviewId });
  assert(!adminReviewDelete.error, adminReviewDelete.error?.message ?? "Admin delete_review failed.");
  const { data: listedAfter } = await reviewBuyer.rpc("list_reviews", { p_product: productId, p_limit: 50 });
  assert(
    !(listedAfter ?? []).some((row) => row.id === reviewId),
    "list_reviews still returned the deleted review.",
  );
  const { data: reviewRow } = await admin.from("product_reviews").select("id").eq("id", reviewId).maybeSingle();
  assert(!reviewRow, "delete_review left the review row in place (hard delete required).");

  const { data: ratingsAfter, error: ratingsAfterError } = await reviewBuyer.rpc("review_rating_rows");
  assert(!ratingsAfterError, ratingsAfterError?.message ?? "review_rating_rows failed after delete.");
  const ratingCountAfter = (ratingsAfter ?? []).filter((row) => row.product_id === productId).length;
  assert(
    ratingCountAfter === ratingCountBefore - 1,
    `Storefront rating aggregate did not drop after delete (before ${ratingCountBefore}, after ${ratingCountAfter}).`,
  );

  // Author path unchanged: after moderation, the paid buyer can submit again and delete their own review.
  const { data: ownReviewId, error: ownSubmitError } = await reviewBuyer.rpc("submit_review", {
    p_product: productId,
    p_rating: 4,
    p_body: "A second note after moderation cleared the first review from the shelf.",
    p_location: "Kochi",
  });
  assert(!ownSubmitError && ownReviewId, ownSubmitError?.message ?? "Author could not submit again.");
  const ownDelete = await reviewBuyer.rpc("delete_review", { p_review: ownReviewId });
  assert(!ownDelete.error, ownDelete.error?.message ?? "Author could not delete own review.");
  const { data: listedAfterOwnDelete } = await reviewBuyer.rpc("list_reviews", {
    p_product: productId,
    p_limit: 50,
  });
  assert(
    !(listedAfterOwnDelete ?? []).some((row) => row.id === ownReviewId),
    "list_reviews still returned the author-deleted review.",
  );
  const { data: ownReviewRow } = await admin.from("product_reviews").select("id").eq("id", ownReviewId).maybeSingle();
  assert(!ownReviewRow, "Author delete_review left the review row in place.");

  await admin.from("products").update({ stock: startingStock }).eq("id", productId);

  // Phase 3 PR 3A.4: mark_order_returned — idempotent stock restore + revenue exclusion.
  // Fresh fixture buyer so place_order rate limits on earlier accounts are not hit.
  const returnEmail = `return.${stamp}@earthhitta.test`;
  const { data: returnAuth, error: returnAuthError } = await admin.auth.admin.createUser({
    email: returnEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Return Fixture" },
  });
  assert(!returnAuthError && returnAuth?.user, returnAuthError?.message ?? "Could not create return fixture buyer.");
  created.push(returnAuth.user.id);
  const returnBuyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const returnSignIn = await returnBuyer.auth.signInWithPassword({ email: returnEmail, password });
  assert(!returnSignIn.error, returnSignIn.error?.message ?? "Return fixture buyer could not sign in.");
  const { data: returnCart, error: returnCartError } = await returnBuyer.from("carts").select("id").single();
  assert(!returnCartError && returnCart, "Return fixture buyer did not receive a bag.");
  const returnAddress = { ...address, p_full_name: "Return Fixture" };

  const markReturnProsecdef = pgScalar(`
    SELECT prosecdef::text
    FROM pg_proc
    WHERE proname = 'mark_order_returned'
      AND pronamespace = 'public'::regnamespace
      AND pg_get_function_identity_arguments(oid) = 'p_order uuid'
  `);
  assert(
    markReturnProsecdef === "t" || markReturnProsecdef === "true",
    `mark_order_returned must be SECURITY DEFINER, saw '${markReturnProsecdef}'.`,
  );
  const markReturnSearchPath = pgScalar(`
    SELECT coalesce(array_to_string(proconfig, ','), '')
    FROM pg_proc
    WHERE proname = 'mark_order_returned'
      AND pronamespace = 'public'::regnamespace
      AND pg_get_function_identity_arguments(oid) = 'p_order uuid'
  `);
  assert(
    markReturnSearchPath.toLowerCase().includes("search_path=public") ||
      markReturnSearchPath.toLowerCase().includes("search_path = public"),
    `mark_order_returned must pin search_path, saw '${markReturnSearchPath}'.`,
  );
  const markReturnAnonExec = pgScalar(`
    SELECT has_function_privilege('anon', 'public.mark_order_returned(uuid)', 'EXECUTE')::text
  `);
  assert(
    markReturnAnonExec === "f" || markReturnAnonExec === "false",
    `anon must not EXECUTE mark_order_returned, saw '${markReturnAnonExec}'.`,
  );
  const markReturnPublicExec = pgScalar(`
    SELECT has_function_privilege('public', 'public.mark_order_returned(uuid)', 'EXECUTE')::text
  `);
  assert(
    markReturnPublicExec === "f" || markReturnPublicExec === "false",
    `PUBLIC must not EXECUTE mark_order_returned, saw '${markReturnPublicExec}'.`,
  );

  await admin.from("order_attempts").delete().eq("user_id", returnAuth.user.id);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);

  async function placeReturnFixtureOrder(keySuffix, quantity = 7) {
    await admin.from("order_attempts").delete().eq("user_id", returnAuth.user.id);
    await returnBuyer.from("cart_items").delete().eq("cart_id", returnCart.id);
    await returnBuyer.from("cart_items").insert({ cart_id: returnCart.id, product_id: productId, quantity });
    const { data: id, error } = await returnBuyer.rpc("place_order", {
      ...returnAddress,
      p_phone: "9000000088",
      p_idempotency_key: `p3-3a4-${keySuffix}-${stamp}`,
    });
    assert(!error && id, error?.message ?? `Could not place return fixture ${keySuffix}.`);
    return id;
  }

  // Unpaid order rejected (even with eligible shipment).
  const unpaidReturnId = await placeReturnFixtureOrder("unpaid");
  await admin.from("shipments").upsert({
    order_id: unpaidReturnId,
    provider: "shiprocket",
    status: "booked",
    awb: null,
    updated_at: new Date().toISOString(),
  });
  const unpaidReturn = await other.rpc("mark_order_returned", { p_order: unpaidReturnId });
  assert(unpaidReturn.error, "Unpaid order must not be marked returned.");
  assert(
    String(unpaidReturn.error.message).includes("paid"),
    `Unpaid return message unexpected: ${unpaidReturn.error.message}`,
  );
  const { data: unpaidReturnRow } = await admin
    .from("orders")
    .select("returned_at, payment_status")
    .eq("id", unpaidReturnId)
    .single();
  assert(unpaidReturnRow?.returned_at == null, "Unpaid reject must leave returned_at null.");
  assert(unpaidReturnRow?.payment_status === "unpaid", "Unpaid reject must leave payment unpaid.");
  await returnBuyer.rpc("cancel_order", { p_order: unpaidReturnId });

  // Paid but unshipped / non-eligible shipment (queued) rejected.
  const queuedReturnId = await placeReturnFixtureOrder("queued");
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", queuedReturnId);
  await admin.from("shipments").upsert({
    order_id: queuedReturnId,
    provider: "shiprocket",
    status: "queued",
    awb: null,
    updated_at: new Date().toISOString(),
  });
  const { data: stockBeforeQueuedReturn } = await admin.from("products").select("stock").eq("id", productId).single();
  const queuedReturn = await other.rpc("mark_order_returned", { p_order: queuedReturnId });
  assert(queuedReturn.error, "Paid queued (unshipped) order must not be marked returned.");
  assert(
    String(queuedReturn.error.message).includes("shipped"),
    `Unshipped return message unexpected: ${queuedReturn.error.message}`,
  );
  const { data: stockAfterQueuedReturn } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterQueuedReturn.stock === stockBeforeQueuedReturn.stock,
    "Unshipped return reject must not change stock.",
  );
  const { data: queuedReturnRow } = await admin.from("orders").select("returned_at").eq("id", queuedReturnId).single();
  assert(queuedReturnRow?.returned_at == null, "Unshipped reject must leave returned_at null.");
  await admin.from("orders").delete().eq("id", queuedReturnId);

  // Customer / non-admin denied; anon execute denied at privilege + RPC layer.
  const denyReturnId = await placeReturnFixtureOrder("deny");
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", denyReturnId);
  await admin.from("shipments").upsert({
    order_id: denyReturnId,
    provider: "shiprocket",
    status: "delivered",
    awb: null,
    updated_at: new Date().toISOString(),
  });
  const customerReturn = await returnBuyer.rpc("mark_order_returned", { p_order: denyReturnId });
  assert(customerReturn.error, "Customer must not mark an order returned.");
  assert(
    String(customerReturn.error.message).includes("administrator") ||
      String(customerReturn.error.message).toLowerCase().includes("permission"),
    `Customer return message unexpected: ${customerReturn.error.message}`,
  );
  const anonReturnClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonReturn = await anonReturnClient.rpc("mark_order_returned", { p_order: denyReturnId });
  assert(anonReturn.error, "Anon must not call mark_order_returned.");
  assert(
    /permission denied|not granted|403|42501|administrator/i.test(String(anonReturn.error.message)),
    `Anon return error unexpected: ${anonReturn.error.message}`,
  );
  const { data: denyReturnRow } = await admin.from("orders").select("returned_at").eq("id", denyReturnId).single();
  assert(denyReturnRow?.returned_at == null, "Denied return must leave returned_at null.");
  await admin.from("orders").delete().eq("id", denyReturnId);

  // Idempotent stock restore: first call restores once; second call is a clean no-op.
  const returnQty = 7;
  const idempotentReturnId = await placeReturnFixtureOrder("idempotent", returnQty);
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", idempotentReturnId);
  await admin.from("shipments").upsert({
    order_id: idempotentReturnId,
    provider: "shiprocket",
    status: "in_transit",
    awb: "RTO-TEST-1",
    updated_at: new Date().toISOString(),
  });
  const { data: stockBeforeReturn } = await admin.from("products").select("stock").eq("id", productId).single();
  const firstReturn = await other.rpc("mark_order_returned", { p_order: idempotentReturnId });
  assert(!firstReturn.error, firstReturn.error?.message ?? "Admin mark_order_returned failed.");
  assert(firstReturn.data?.ok === true, `First return should ok=true, saw ${JSON.stringify(firstReturn.data)}`);
  assert(
    firstReturn.data?.already_returned === false,
    `First return should already_returned=false, saw ${JSON.stringify(firstReturn.data)}`,
  );
  assert(firstReturn.data?.returned_at, "First return must include returned_at.");
  const { data: stockAfterFirstReturn } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterFirstReturn.stock === stockBeforeReturn.stock + returnQty,
    `First return should restore ${returnQty} units, was ${stockBeforeReturn.stock}, now ${stockAfterFirstReturn.stock}.`,
  );
  const { data: returnedOrder } = await admin
    .from("orders")
    .select("returned_at, payment_status, status")
    .eq("id", idempotentReturnId)
    .single();
  assert(returnedOrder?.returned_at != null, "First return must set returned_at.");
  assert(returnedOrder?.payment_status === "paid", "Return must leave payment_status paid.");
  const { data: returnedShipment } = await admin
    .from("shipments")
    .select("status")
    .eq("order_id", idempotentReturnId)
    .single();
  assert(returnedShipment?.status === "returned", `Shipment should be returned, saw ${returnedShipment?.status}.`);

  const secondReturn = await other.rpc("mark_order_returned", { p_order: idempotentReturnId });
  assert(!secondReturn.error, secondReturn.error?.message ?? "Second mark_order_returned failed.");
  assert(secondReturn.data?.ok === true, `Second return should ok=true, saw ${JSON.stringify(secondReturn.data)}`);
  assert(
    secondReturn.data?.already_returned === true,
    `Second return should already_returned=true, saw ${JSON.stringify(secondReturn.data)}`,
  );
  const { data: stockAfterSecondReturn } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterSecondReturn.stock === stockAfterFirstReturn.stock,
    `Second return must not double-restore stock (was ${stockAfterFirstReturn.stock}, now ${stockAfterSecondReturn.stock}).`,
  );
  const { data: returnedOrderAgain } = await admin.from("orders").select("returned_at").eq("id", idempotentReturnId).single();
  assert(
    returnedOrderAgain?.returned_at === returnedOrder?.returned_at,
    "Second return must keep the original returned_at.",
  );

  // product_units_sold excludes returned orders (returned_at IS NOT NULL).
  const unitsWithReturned = await other.rpc("product_units_sold");
  assert(!unitsWithReturned.error, unitsWithReturned.error?.message ?? "product_units_sold failed with returned fixture.");
  const teaUnitsReturned = (rows) => {
    const row = (rows ?? []).find((entry) => entry.product_id === productId);
    return Number(row?.units ?? 0);
  };
  const unitsBeforeDeleteReturned = teaUnitsReturned(unitsWithReturned.data);
  await admin.from("orders").delete().eq("id", idempotentReturnId);
  const unitsAfterDeleteReturned = await other.rpc("product_units_sold");
  assert(
    !unitsAfterDeleteReturned.error,
    unitsAfterDeleteReturned.error?.message ?? "product_units_sold failed after deleting returned fixture.",
  );
  assert(
    teaUnitsReturned(unitsAfterDeleteReturned.data) === unitsBeforeDeleteReturned,
    `Returned order must not contribute to product_units_sold (before delete ${unitsBeforeDeleteReturned}, after ${teaUnitsReturned(unitsAfterDeleteReturned.data)}).`,
  );

  // Also verify a fresh paid+shipped order counts, then drops out after return.
  const unitsBaseline = teaUnitsReturned((await other.rpc("product_units_sold")).data);
  const countReturnId = await placeReturnFixtureOrder("units-count", returnQty);
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", countReturnId);
  await admin.from("shipments").upsert({
    order_id: countReturnId,
    provider: "shiprocket",
    status: "delivered",
    awb: null,
    updated_at: new Date().toISOString(),
  });
  const unitsPaidShipped = await other.rpc("product_units_sold");
  assert(!unitsPaidShipped.error, unitsPaidShipped.error?.message ?? "product_units_sold failed for paid+shipped.");
  assert(
    teaUnitsReturned(unitsPaidShipped.data) === unitsBaseline + returnQty,
    `Paid shipped order should add ${returnQty} units, baseline ${unitsBaseline}, saw ${teaUnitsReturned(unitsPaidShipped.data)}.`,
  );
  const countMark = await other.rpc("mark_order_returned", { p_order: countReturnId });
  assert(!countMark.error, countMark.error?.message ?? "mark_order_returned failed for units-count fixture.");
  const unitsAfterMark = await other.rpc("product_units_sold");
  assert(!unitsAfterMark.error, unitsAfterMark.error?.message ?? "product_units_sold failed after mark returned.");
  assert(
    teaUnitsReturned(unitsAfterMark.data) === unitsBaseline,
    `After return, units should return to ${unitsBaseline}, saw ${teaUnitsReturned(unitsAfterMark.data)}.`,
  );
  await admin.from("orders").delete().eq("id", countReturnId);

  // Paid-cancel regression: cancel_order still refuses a paid order (3A.4 must not weaken this).
  const paidCancelRegId = await placeReturnFixtureOrder("paid-cancel-reg");
  const { data: stockBeforePaidCancelReg } = await admin.from("products").select("stock").eq("id", productId).single();
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", paidCancelRegId);
  const paidCancelReg = await returnBuyer.rpc("cancel_order", { p_order: paidCancelRegId });
  assert(paidCancelReg.error, "Paid order cancel must still be refused after 3A.4.");
  assert(String(paidCancelReg.error.message).includes("paid"), paidCancelReg.error.message);
  const { data: paidCancelRegOrder } = await admin
    .from("orders")
    .select("status, payment_status, returned_at")
    .eq("id", paidCancelRegId)
    .single();
  assert(paidCancelRegOrder?.status === "placed", `Paid cancel refuse left status ${paidCancelRegOrder?.status}.`);
  assert(paidCancelRegOrder?.payment_status === "paid", `Paid cancel refuse left payment ${paidCancelRegOrder?.payment_status}.`);
  assert(paidCancelRegOrder?.returned_at == null, "Paid cancel refuse must not set returned_at.");
  const { data: stockAfterPaidCancelReg } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterPaidCancelReg.stock === stockBeforePaidCancelReg.stock,
    "Paid cancel refuse must not change stock.",
  );
  await admin.from("orders").delete().eq("id", paidCancelRegId);
  await returnBuyer.from("cart_items").delete().eq("cart_id", returnCart.id);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);

  // Phase 3 PR 3B.1: email_outbox RLS, grants, and idempotent enqueue_email_outbox.
  const emailOutboxFn = "public.enqueue_email_outbox(text, text, text, uuid, jsonb, timestamptz)";
  const emailOutboxProsecdef = pgScalar(`
    SELECT prosecdef::text
    FROM pg_proc
    WHERE oid = '${emailOutboxFn}'::regprocedure
  `);
  assert(
    emailOutboxProsecdef === "t" || emailOutboxProsecdef === "true",
    `enqueue_email_outbox must be SECURITY DEFINER, saw '${emailOutboxProsecdef}'.`,
  );
  const emailOutboxSearchPath = pgScalar(`
    SELECT coalesce(array_to_string(proconfig, ','), '')
    FROM pg_proc
    WHERE oid = '${emailOutboxFn}'::regprocedure
  `);
  assert(
    emailOutboxSearchPath.toLowerCase().includes("search_path=public") ||
      emailOutboxSearchPath.toLowerCase().includes("search_path = public"),
    `enqueue_email_outbox must pin search_path, saw '${emailOutboxSearchPath}'.`,
  );
  const emailOutboxPublicExec = pgScalar(`
    SELECT has_function_privilege('public', '${emailOutboxFn}', 'EXECUTE')::text
  `);
  assert(
    emailOutboxPublicExec === "f" || emailOutboxPublicExec === "false",
    `PUBLIC must not EXECUTE enqueue_email_outbox, saw '${emailOutboxPublicExec}'.`,
  );
  const emailOutboxAnonExec = pgScalar(`
    SELECT has_function_privilege('anon', '${emailOutboxFn}', 'EXECUTE')::text
  `);
  assert(
    emailOutboxAnonExec === "f" || emailOutboxAnonExec === "false",
    `anon must not EXECUTE enqueue_email_outbox, saw '${emailOutboxAnonExec}'.`,
  );
  const emailOutboxAuthExec = pgScalar(`
    SELECT has_function_privilege('authenticated', '${emailOutboxFn}', 'EXECUTE')::text
  `);
  assert(
    emailOutboxAuthExec === "f" || emailOutboxAuthExec === "false",
    `authenticated must not EXECUTE enqueue_email_outbox, saw '${emailOutboxAuthExec}'.`,
  );
  const emailOutboxServiceExec = pgScalar(`
    SELECT has_function_privilege('service_role', '${emailOutboxFn}', 'EXECUTE')::text
  `);
  assert(
    emailOutboxServiceExec === "t" || emailOutboxServiceExec === "true",
    `service_role must EXECUTE enqueue_email_outbox, saw '${emailOutboxServiceExec}'.`,
  );

  const outboxKeyA = `commerce-outbox-${stamp}-a`;
  const outboxKeyB = `commerce-outbox-${stamp}-b`;
  const outboxKeyOrder = `commerce-outbox-${stamp}-order`;
  const outboxEmail = `outbox.${stamp}@earthhitta.test`;
  const outboxPayload = { kind: "commerce-test", stamp };

  const { data: outboxIdA, error: outboxEnqueueError } = await admin.rpc("enqueue_email_outbox", {
    p_template: "order-confirmation",
    p_to_email: outboxEmail,
    p_idempotency_key: outboxKeyA,
    p_order_id: null,
    p_payload: outboxPayload,
  });
  assert(!outboxEnqueueError && outboxIdA, outboxEnqueueError?.message ?? "service_role enqueue_email_outbox failed.");

  const { data: outboxDupId, error: outboxDupError } = await admin.rpc("enqueue_email_outbox", {
    p_template: "order-confirmation",
    p_to_email: outboxEmail,
    p_idempotency_key: outboxKeyA,
    p_order_id: null,
    p_payload: { kind: "should-not-replace" },
  });
  assert(!outboxDupError && outboxDupId, outboxDupError?.message ?? "duplicate enqueue_email_outbox failed.");
  assert(outboxDupId === outboxIdA, `duplicate idempotency_key should return the same id, saw ${outboxDupId} vs ${outboxIdA}.`);

  const { data: outboxRowsA, error: outboxRowsAError } = await admin
    .from("email_outbox")
    .select("id, template, to_email, order_id, payload, status, attempts, idempotency_key")
    .eq("idempotency_key", outboxKeyA);
  assert(!outboxRowsAError, outboxRowsAError?.message ?? "service_role could not read email_outbox.");
  assert((outboxRowsA ?? []).length === 1, `duplicate enqueue left ${(outboxRowsA ?? []).length} rows for one key.`);
  assert(outboxRowsA[0].id === outboxIdA, "email_outbox row id mismatch after duplicate enqueue.");
  assert(outboxRowsA[0].status === "queued", `default status should be queued, saw ${outboxRowsA[0].status}.`);
  assert(outboxRowsA[0].attempts === 0, `default attempts should be 0, saw ${outboxRowsA[0].attempts}.`);
  assert(outboxRowsA[0].order_id == null, "null order_id enqueue stored a non-null order_id.");
  assert(outboxRowsA[0].to_email === outboxEmail, `to_email mismatch, saw ${outboxRowsA[0].to_email}.`);
  assert(outboxRowsA[0].template === "order-confirmation", `template mismatch, saw ${outboxRowsA[0].template}.`);
  assert(outboxRowsA[0].payload?.kind === "commerce-test", "payload was not stored on first enqueue.");

  const { data: outboxIdB, error: outboxEnqueueBError } = await admin.rpc("enqueue_email_outbox", {
    p_template: "payment-failed",
    p_to_email: outboxEmail,
    p_idempotency_key: outboxKeyB,
    p_order_id: null,
    p_payload: { kind: "second-row" },
  });
  assert(!outboxEnqueueBError && outboxIdB, outboxEnqueueBError?.message ?? "second enqueue_email_outbox failed.");
  assert(outboxIdB !== outboxIdA, "a new idempotency_key must create a different outbox id.");

  const { data: outboxIdWithOrder, error: outboxOrderError } = await admin.rpc("enqueue_email_outbox", {
    p_template: "order-confirmation",
    p_to_email: outboxEmail,
    p_idempotency_key: outboxKeyOrder,
    p_order_id: packOrderId,
    p_payload: { orderId: packOrderId },
  });
  assert(
    !outboxOrderError && outboxIdWithOrder,
    outboxOrderError?.message ?? "enqueue_email_outbox with order_id failed.",
  );
  const { data: outboxOrderRow, error: outboxOrderRowError } = await admin
    .from("email_outbox")
    .select("id, order_id, status, attempts")
    .eq("id", outboxIdWithOrder)
    .single();
  assert(!outboxOrderRowError && outboxOrderRow, outboxOrderRowError?.message ?? "Could not read order-linked outbox row.");
  assert(outboxOrderRow.order_id === packOrderId, `order_id mismatch, saw ${outboxOrderRow.order_id}.`);
  assert(outboxOrderRow.status === "queued", `order-linked status should be queued, saw ${outboxOrderRow.status}.`);
  assert(outboxOrderRow.attempts === 0, `order-linked attempts should be 0, saw ${outboxOrderRow.attempts}.`);

  const { data: adminOutboxRows, error: adminOutboxSelectError } = await other
    .from("email_outbox")
    .select("id, template, status, idempotency_key")
    .in("idempotency_key", [outboxKeyA, outboxKeyB, outboxKeyOrder]);
  assert(
    !adminOutboxSelectError && (adminOutboxRows ?? []).length === 3,
    adminOutboxSelectError?.message ?? "Admin could not select email_outbox rows.",
  );
  assert(
    (adminOutboxRows ?? []).some((row) => row.id === outboxIdA),
    "Admin select missed the first outbox row.",
  );

  const { data: anonOutboxRows, error: anonOutboxSelectError } = await anonClient
    .from("email_outbox")
    .select("id, to_email")
    .eq("idempotency_key", outboxKeyA);
  assert(
    anonOutboxSelectError || (anonOutboxRows ?? []).length === 0,
    "Anonymous visitors can read email_outbox.",
  );
  const anonOutboxInsert = await anonClient.from("email_outbox").insert({
    template: "order-confirmation",
    to_email: outboxEmail,
    idempotency_key: `commerce-outbox-${stamp}-anon-insert`,
    payload: {},
  });
  assert(anonOutboxInsert.error, "Anonymous visitors can insert email_outbox.");
  const anonOutboxUpdate = await anonClient
    .from("email_outbox")
    .update({ status: "sent" })
    .eq("id", outboxIdA)
    .select("id");
  assert(
    anonOutboxUpdate.error || (anonOutboxUpdate.data ?? []).length === 0,
    "Anonymous visitors can update email_outbox.",
  );
  const anonOutboxDelete = await anonClient.from("email_outbox").delete().eq("id", outboxIdA).select("id");
  assert(
    anonOutboxDelete.error || (anonOutboxDelete.data ?? []).length === 0,
    "Anonymous visitors can delete email_outbox.",
  );

  const { data: buyerOutboxRows, error: buyerOutboxSelectError } = await buyer
    .from("email_outbox")
    .select("id, to_email")
    .eq("idempotency_key", outboxKeyA);
  assert(
    buyerOutboxSelectError || (buyerOutboxRows ?? []).length === 0,
    "A non-admin customer can read email_outbox.",
  );
  const buyerOutboxInsert = await buyer.from("email_outbox").insert({
    template: "order-confirmation",
    to_email: outboxEmail,
    idempotency_key: `commerce-outbox-${stamp}-buyer-insert`,
    payload: {},
  });
  assert(buyerOutboxInsert.error, "A non-admin customer can insert email_outbox.");
  const buyerOutboxUpdate = await buyer
    .from("email_outbox")
    .update({ status: "sent" })
    .eq("id", outboxIdA)
    .select("id");
  assert(
    buyerOutboxUpdate.error || (buyerOutboxUpdate.data ?? []).length === 0,
    "A non-admin customer can update email_outbox.",
  );
  const buyerOutboxDelete = await buyer.from("email_outbox").delete().eq("id", outboxIdA).select("id");
  assert(
    buyerOutboxDelete.error || (buyerOutboxDelete.data ?? []).length === 0,
    "A non-admin customer can delete email_outbox.",
  );

  const adminOutboxInsert = await other.from("email_outbox").insert({
    template: "order-confirmation",
    to_email: outboxEmail,
    idempotency_key: `commerce-outbox-${stamp}-admin-insert`,
    payload: {},
  });
  assert(adminOutboxInsert.error, "Authenticated admin can directly insert email_outbox.");
  const adminOutboxUpdate = await other
    .from("email_outbox")
    .update({ status: "sent" })
    .eq("id", outboxIdA)
    .select("id");
  assert(
    adminOutboxUpdate.error || (adminOutboxUpdate.data ?? []).length === 0,
    "Authenticated admin can directly update email_outbox.",
  );
  const { data: outboxAfterAdminUpdate } = await admin
    .from("email_outbox")
    .select("status")
    .eq("id", outboxIdA)
    .single();
  assert(outboxAfterAdminUpdate?.status === "queued", "Admin update changed email_outbox status.");
  const adminOutboxDelete = await other.from("email_outbox").delete().eq("id", outboxIdA).select("id");
  assert(
    adminOutboxDelete.error || (adminOutboxDelete.data ?? []).length === 0,
    "Authenticated admin can directly delete email_outbox.",
  );
  const { data: outboxAfterAdminDelete } = await admin
    .from("email_outbox")
    .select("id")
    .eq("id", outboxIdA)
    .maybeSingle();
  assert(outboxAfterAdminDelete?.id === outboxIdA, "Admin delete removed an email_outbox row.");

  const anonEnqueue = await anonClient.rpc("enqueue_email_outbox", {
    p_template: "order-confirmation",
    p_to_email: outboxEmail,
    p_idempotency_key: `commerce-outbox-${stamp}-anon-rpc`,
  });
  assert(anonEnqueue.error, "anon must not call enqueue_email_outbox.");
  assert(
    /permission denied|not granted|403|42501/i.test(String(anonEnqueue.error.message)),
    `anon enqueue error should be permission denied, got: ${anonEnqueue.error.message}`,
  );

  const buyerEnqueue = await buyer.rpc("enqueue_email_outbox", {
    p_template: "order-confirmation",
    p_to_email: outboxEmail,
    p_idempotency_key: `commerce-outbox-${stamp}-buyer-rpc`,
  });
  assert(buyerEnqueue.error, "authenticated customer must not call enqueue_email_outbox.");
  assert(
    /permission denied|not granted|403|42501/i.test(String(buyerEnqueue.error.message)),
    `authenticated enqueue error should be permission denied, got: ${buyerEnqueue.error.message}`,
  );

  const adminEnqueue = await other.rpc("enqueue_email_outbox", {
    p_template: "order-confirmation",
    p_to_email: outboxEmail,
    p_idempotency_key: `commerce-outbox-${stamp}-admin-rpc`,
  });
  assert(adminEnqueue.error, "authenticated admin must not call enqueue_email_outbox.");
  assert(
    /permission denied|not granted|403|42501/i.test(String(adminEnqueue.error.message)),
    `admin enqueue error should be permission denied, got: ${adminEnqueue.error.message}`,
  );

  const { data: outboxAfterDenied, error: outboxAfterDeniedError } = await admin
    .from("email_outbox")
    .select("id")
    .like("idempotency_key", `commerce-outbox-${stamp}%`);
  assert(!outboxAfterDeniedError, outboxAfterDeniedError?.message ?? "Could not recount email_outbox fixtures.");
  assert(
    (outboxAfterDenied ?? []).length === 3,
    `denied enqueue paths should leave exactly 3 fixture rows, saw ${(outboxAfterDenied ?? []).length}.`,
  );

  // Phase 3 PR 3B.3: claim_email_outbox security, behavior, SKIP LOCKED, and pg_cron job.
  // Park every currently due queued outbox row (3B.1 enqueue fixtures + leftover
  // 3B.4 order:{id}:expired rows from earlier expire_stale_orders) so claim asserts
  // only see the claim-* fixtures inserted below. Do not weaken claim counts.
  const { error: parkEnqueueError } = await admin
    .from("email_outbox")
    .update({ status: "sent" })
    .eq("status", "queued")
    .lte("run_after", new Date().toISOString());
  assert(!parkEnqueueError, parkEnqueueError?.message ?? "Could not park due outbox rows before claim tests.");
  const { count: dueQueuedAfterPark, error: dueQueuedAfterParkError } = await admin
    .from("email_outbox")
    .select("id", { count: "exact", head: true })
    .eq("status", "queued")
    .lte("run_after", new Date().toISOString());
  assert(!dueQueuedAfterParkError, dueQueuedAfterParkError?.message ?? "Could not count due queued rows after park.");
  assert(
    (dueQueuedAfterPark ?? 0) === 0,
    `expected 0 due queued outbox rows after park, saw ${dueQueuedAfterPark}.`,
  );

  const claimEmailOutboxFn = "public.claim_email_outbox(integer)";
  const claimEmailProsecdef = pgScalar(`
    SELECT prosecdef::text
    FROM pg_proc
    WHERE oid = '${claimEmailOutboxFn}'::regprocedure
  `);
  assert(
    claimEmailProsecdef === "t" || claimEmailProsecdef === "true",
    `claim_email_outbox must be SECURITY DEFINER, saw '${claimEmailProsecdef}'.`,
  );
  const claimEmailSearchPath = pgScalar(`
    SELECT coalesce(array_to_string(proconfig, ','), '')
    FROM pg_proc
    WHERE oid = '${claimEmailOutboxFn}'::regprocedure
  `);
  assert(
    claimEmailSearchPath.toLowerCase().includes("search_path=public") ||
      claimEmailSearchPath.toLowerCase().includes("search_path = public"),
    `claim_email_outbox must pin search_path, saw '${claimEmailSearchPath}'.`,
  );
  const claimEmailPublicExec = pgScalar(`
    SELECT has_function_privilege('public', '${claimEmailOutboxFn}', 'EXECUTE')::text
  `);
  assert(
    claimEmailPublicExec === "f" || claimEmailPublicExec === "false",
    `PUBLIC must not EXECUTE claim_email_outbox, saw '${claimEmailPublicExec}'.`,
  );
  const claimEmailAnonExec = pgScalar(`
    SELECT has_function_privilege('anon', '${claimEmailOutboxFn}', 'EXECUTE')::text
  `);
  assert(
    claimEmailAnonExec === "f" || claimEmailAnonExec === "false",
    `anon must not EXECUTE claim_email_outbox, saw '${claimEmailAnonExec}'.`,
  );
  const claimEmailAuthExec = pgScalar(`
    SELECT has_function_privilege('authenticated', '${claimEmailOutboxFn}', 'EXECUTE')::text
  `);
  assert(
    claimEmailAuthExec === "f" || claimEmailAuthExec === "false",
    `authenticated must not EXECUTE claim_email_outbox, saw '${claimEmailAuthExec}'.`,
  );
  const claimEmailServiceExec = pgScalar(`
    SELECT has_function_privilege('service_role', '${claimEmailOutboxFn}', 'EXECUTE')::text
  `);
  assert(
    claimEmailServiceExec === "t" || claimEmailServiceExec === "true",
    `service_role must EXECUTE claim_email_outbox, saw '${claimEmailServiceExec}'.`,
  );

  const claimCronJob = pgScalar(`
    SELECT coalesce(string_agg(jobname || ':' || schedule, ',' ORDER BY jobname), '')
    FROM cron.job
    WHERE jobname = 'earthhitta-email-outbox'
  `);
  assert(
    claimCronJob === "earthhitta-email-outbox:* * * * *",
    `expected pg_cron job earthhitta-email-outbox every minute, saw '${claimCronJob}'.`,
  );
  const claimCronCommand = pgScalar(`
    SELECT coalesce(command, '')
    FROM cron.job
    WHERE jobname = 'earthhitta-email-outbox'
  `);
  assert(
    claimCronCommand.includes("/api/ops/email"),
    `earthhitta-email-outbox command must POST /api/ops/email, saw '${claimCronCommand.slice(0, 120)}'.`,
  );
  assert(
    claimCronCommand.includes("earthhitta_site_url") &&
      claimCronCommand.includes("earthhitta_cron_secret"),
    "earthhitta-email-outbox must reference vault secret names only.",
  );
  assert(
    !/Bearer\s+[A-Za-z0-9_\-]{8,}/.test(claimCronCommand),
    "earthhitta-email-outbox must not hardcode a bearer token value.",
  );

  const claimPrefix = `commerce-claim-${stamp}`;
  const claimEmail = `claim.${stamp}@earthhitta.test`;
  const claimFixtures = [
    {
      key: `${claimPrefix}-due-a`,
      status: "queued",
      attempts: 0,
      run_after: new Date(Date.now() - 60_000).toISOString(),
    },
    {
      key: `${claimPrefix}-due-b`,
      status: "queued",
      attempts: 1,
      run_after: new Date(Date.now() - 30_000).toISOString(),
    },
    {
      key: `${claimPrefix}-due-c`,
      status: "queued",
      attempts: 2,
      run_after: new Date(Date.now() - 10_000).toISOString(),
    },
    {
      key: `${claimPrefix}-future`,
      status: "queued",
      attempts: 0,
      run_after: new Date(Date.now() + 3_600_000).toISOString(),
    },
    {
      key: `${claimPrefix}-processing`,
      status: "processing",
      attempts: 1,
      run_after: new Date(Date.now() - 60_000).toISOString(),
    },
    {
      key: `${claimPrefix}-sent`,
      status: "sent",
      attempts: 1,
      run_after: new Date(Date.now() - 60_000).toISOString(),
    },
    {
      key: `${claimPrefix}-failed`,
      status: "failed",
      attempts: 5,
      run_after: new Date(Date.now() - 60_000).toISOString(),
    },
    {
      key: `${claimPrefix}-attempts-max`,
      status: "queued",
      attempts: 5,
      run_after: new Date(Date.now() - 60_000).toISOString(),
    },
  ];

  for (const fixture of claimFixtures) {
    const { error: claimInsertError } = await admin.from("email_outbox").insert({
      template: "order-confirmation",
      to_email: claimEmail,
      idempotency_key: fixture.key,
      payload: { kind: "claim-fixture", key: fixture.key },
      status: fixture.status,
      attempts: fixture.attempts,
      run_after: fixture.run_after,
    });
    assert(!claimInsertError, claimInsertError?.message ?? `Could not insert claim fixture ${fixture.key}.`);
  }

  const { data: claimDueIds, error: claimDueIdsError } = await admin
    .from("email_outbox")
    .select("id, idempotency_key, status, attempts")
    .in("idempotency_key", [`${claimPrefix}-due-a`, `${claimPrefix}-due-b`, `${claimPrefix}-due-c`])
    .order("idempotency_key");
  assert(!claimDueIdsError && (claimDueIds ?? []).length === 3, claimDueIdsError?.message ?? "Could not load due claim fixtures.");

  const anonClaim = await anonClient.rpc("claim_email_outbox", { p_batch_size: 5 });
  assert(anonClaim.error, "anon must not call claim_email_outbox.");
  assert(
    /permission denied|not granted|403|42501/i.test(String(anonClaim.error.message)),
    `anon claim error should be permission denied, got: ${anonClaim.error.message}`,
  );

  const buyerClaim = await buyer.rpc("claim_email_outbox", { p_batch_size: 5 });
  assert(buyerClaim.error, "authenticated customer must not call claim_email_outbox.");
  assert(
    /permission denied|not granted|403|42501/i.test(String(buyerClaim.error.message)),
    `buyer claim error should be permission denied, got: ${buyerClaim.error.message}`,
  );

  const adminClaim = await other.rpc("claim_email_outbox", { p_batch_size: 5 });
  assert(adminClaim.error, "authenticated admin must not call claim_email_outbox.");
  assert(
    /permission denied|not granted|403|42501/i.test(String(adminClaim.error.message)),
    `admin claim error should be permission denied, got: ${adminClaim.error.message}`,
  );

  const { data: claimedOne, error: claimedOneError } = await admin.rpc("claim_email_outbox", {
    p_batch_size: 1,
  });
  assert(!claimedOneError, claimedOneError?.message ?? "service_role claim_email_outbox(1) failed.");
  assert(Array.isArray(claimedOne) && claimedOne.length === 1, `claim batch 1 should return 1 row, saw ${claimedOne?.length ?? 0}.`);
  assert(claimedOne[0].status === "processing", `claimed row status should be processing, saw ${claimedOne[0].status}.`);
  assert(
    claimedOne[0].idempotency_key === `${claimPrefix}-due-a`,
    `claim should take earliest due row, saw ${claimedOne[0].idempotency_key}.`,
  );
  assert(
    claimedOne[0].attempts === 1,
    `claim must increment attempts once (0→1), saw ${claimedOne[0].attempts}.`,
  );

  const { data: claimedClamp, error: claimedClampError } = await admin.rpc("claim_email_outbox", {
    p_batch_size: 100,
  });
  assert(!claimedClampError, claimedClampError?.message ?? "service_role claim_email_outbox(100) failed.");
  assert(
    Array.isArray(claimedClamp) && claimedClamp.length === 2,
    `claim clamp 100 should take remaining 2 due rows, saw ${claimedClamp?.length ?? 0}.`,
  );
  const claimedClampKeys = new Set((claimedClamp ?? []).map((row) => row.idempotency_key));
  assert(claimedClampKeys.has(`${claimPrefix}-due-b`), "claim missed due-b.");
  assert(claimedClampKeys.has(`${claimPrefix}-due-c`), "claim missed due-c.");
  for (const row of claimedClamp ?? []) {
    assert(row.status === "processing", `clamped claim status should be processing, saw ${row.status}.`);
    assert(
      row.attempts === (row.idempotency_key === `${claimPrefix}-due-b` ? 2 : 3),
      `clamped claim attempts mismatch for ${row.idempotency_key}: ${row.attempts}.`,
    );
  }

  const { data: claimedEmpty, error: claimedEmptyError } = await admin.rpc("claim_email_outbox", {
    p_batch_size: 10,
  });
  assert(!claimedEmptyError, claimedEmptyError?.message ?? "empty claim_email_outbox failed.");
  assert(
    Array.isArray(claimedEmpty) && claimedEmpty.length === 0,
    `no due queued rows should remain, saw ${claimedEmpty?.length ?? 0}.`,
  );

  const { data: skippedRows, error: skippedRowsError } = await admin
    .from("email_outbox")
    .select("idempotency_key, status, attempts")
    .in("idempotency_key", [
      `${claimPrefix}-future`,
      `${claimPrefix}-processing`,
      `${claimPrefix}-sent`,
      `${claimPrefix}-failed`,
      `${claimPrefix}-attempts-max`,
    ]);
  assert(!skippedRowsError && (skippedRows ?? []).length === 5, skippedRowsError?.message ?? "Could not reload skipped claim fixtures.");
  for (const row of skippedRows ?? []) {
    const expected = claimFixtures.find((f) => f.key === row.idempotency_key);
    assert(expected, `unexpected skipped row ${row.idempotency_key}.`);
    assert(
      row.status === expected.status,
      `skipped fixture ${row.idempotency_key} status changed to ${row.status}.`,
    );
    assert(
      row.attempts === expected.attempts,
      `skipped fixture ${row.idempotency_key} attempts changed to ${row.attempts}.`,
    );
  }

  // Batch-size clamp edges via SQL (0 → 1, null default → 10, negatives → 1).
  const { error: claimEdgeInsertError } = await admin.from("email_outbox").insert([
    {
      template: "order-confirmation",
      to_email: claimEmail,
      idempotency_key: `${claimPrefix}-edge-a`,
      payload: {},
      status: "queued",
      attempts: 0,
      run_after: new Date(Date.now() - 5_000).toISOString(),
    },
    {
      template: "order-confirmation",
      to_email: claimEmail,
      idempotency_key: `${claimPrefix}-edge-b`,
      payload: {},
      status: "queued",
      attempts: 0,
      run_after: new Date(Date.now() - 4_000).toISOString(),
    },
  ]);
  assert(!claimEdgeInsertError, claimEdgeInsertError?.message ?? "Could not insert claim edge fixtures.");

  const { data: claimedZero, error: claimedZeroError } = await admin.rpc("claim_email_outbox", {
    p_batch_size: 0,
  });
  assert(!claimedZeroError, claimedZeroError?.message ?? "claim_email_outbox(0) failed.");
  assert(
    Array.isArray(claimedZero) && claimedZero.length === 1,
    `p_batch_size 0 must clamp to 1, saw ${claimedZero?.length ?? 0}.`,
  );

  const { data: claimedNeg, error: claimedNegError } = await admin.rpc("claim_email_outbox", {
    p_batch_size: -5,
  });
  assert(!claimedNegError, claimedNegError?.message ?? "claim_email_outbox(-5) failed.");
  assert(
    Array.isArray(claimedNeg) && claimedNeg.length === 1,
    `p_batch_size -5 must clamp to 1, saw ${claimedNeg?.length ?? 0}.`,
  );

  // Concurrent SKIP LOCKED: hold FOR UPDATE on one due row; claim must skip it.
  const { error: skipLockInsertError } = await admin.from("email_outbox").insert([
    {
      template: "order-confirmation",
      to_email: claimEmail,
      idempotency_key: `${claimPrefix}-lock-a`,
      payload: {},
      status: "queued",
      attempts: 0,
      run_after: new Date(Date.now() - 3_000).toISOString(),
    },
    {
      template: "order-confirmation",
      to_email: claimEmail,
      idempotency_key: `${claimPrefix}-lock-b`,
      payload: {},
      status: "queued",
      attempts: 0,
      run_after: new Date(Date.now() - 2_000).toISOString(),
    },
  ]);
  assert(!skipLockInsertError, skipLockInsertError?.message ?? "Could not insert SKIP LOCKED fixtures.");

  const { data: lockRows, error: lockRowsError } = await admin
    .from("email_outbox")
    .select("id, idempotency_key")
    .in("idempotency_key", [`${claimPrefix}-lock-a`, `${claimPrefix}-lock-b`]);
  assert(!lockRowsError && (lockRows ?? []).length === 2, lockRowsError?.message ?? "Could not load SKIP LOCKED fixtures.");
  const lockA = (lockRows ?? []).find((row) => row.idempotency_key === `${claimPrefix}-lock-a`);
  const lockB = (lockRows ?? []).find((row) => row.idempotency_key === `${claimPrefix}-lock-b`);
  assert(lockA?.id && lockB?.id, "SKIP LOCKED fixture ids missing.");

  const lockHolder = spawn(
    "psql",
    [dbUrl, "-v", "ON_ERROR_STOP=1", "-q"],
    { stdio: ["pipe", "pipe", "pipe"] },
  );
  let lockHolderReady = false;
  const lockHolderOut = [];
  lockHolder.stdout.on("data", (chunk) => {
    const text = String(chunk);
    lockHolderOut.push(text);
    if (text.includes("LOCK_READY")) {
      lockHolderReady = true;
    }
  });
  lockHolder.stderr.on("data", (chunk) => {
    lockHolderOut.push(String(chunk));
  });

  try {
    lockHolder.stdin.write("BEGIN;\n");
    lockHolder.stdin.write(
      `SELECT id FROM public.email_outbox WHERE id = '${lockA.id}' FOR UPDATE;\n`,
    );
    lockHolder.stdin.write("SELECT 'LOCK_READY' AS ready;\n");

    const lockWaitStarted = Date.now();
    while (!lockHolderReady && Date.now() - lockWaitStarted < 10_000) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert(lockHolderReady, `Could not acquire FOR UPDATE lock for SKIP LOCKED test: ${lockHolderOut.join("")}`);

    const { data: claimedWhileLocked, error: claimedWhileLockedError } = await admin.rpc(
      "claim_email_outbox",
      { p_batch_size: 10 },
    );
    assert(
      !claimedWhileLockedError,
      claimedWhileLockedError?.message ?? "claim_email_outbox during SKIP LOCKED failed.",
    );
    const claimedWhileLockedIds = new Set((claimedWhileLocked ?? []).map((row) => row.id));
    assert(
      !claimedWhileLockedIds.has(lockA.id),
      "claim_email_outbox claimed a row held by FOR UPDATE (SKIP LOCKED failed).",
    );
    assert(
      claimedWhileLockedIds.has(lockB.id),
      "claim_email_outbox should claim the unlocked due row.",
    );
    assert(
      (claimedWhileLocked ?? []).length === 1,
      `expected exactly 1 unlocked claim while lock held, saw ${(claimedWhileLocked ?? []).length}.`,
    );
  } finally {
    try {
      lockHolder.stdin.write("ROLLBACK;\n");
      lockHolder.stdin.write("\\q\n");
    } catch {
      // stdin may already be closed if psql exited early.
    }
    let lockHolderClosed = false;
    await new Promise((resolve) => {
      lockHolder.on("close", () => {
        lockHolderClosed = true;
        resolve();
      });
      setTimeout(resolve, 5_000);
    });
    if (!lockHolderClosed) {
      lockHolder.kill("SIGKILL");
    }
  }

  const { data: claimedAfterUnlock, error: claimedAfterUnlockError } = await admin.rpc(
    "claim_email_outbox",
    { p_batch_size: 10 },
  );
  assert(!claimedAfterUnlockError, claimedAfterUnlockError?.message ?? "claim after unlock failed.");
  assert(
    Array.isArray(claimedAfterUnlock) &&
      claimedAfterUnlock.length === 1 &&
      claimedAfterUnlock[0].id === lockA.id,
    `after unlock, claim should take lock-a, saw ${JSON.stringify(claimedAfterUnlock)}.`,
  );
  assert(
    claimedAfterUnlock[0].status === "processing" && claimedAfterUnlock[0].attempts === 1,
    "unlocked claim must set processing and increment attempts.",
  );

  // Phase 3 PR 3B.4: expire_stale_orders email enqueue + grants via regprocedure.
  const expireFn = "public.expire_stale_orders()";
  const expireProsecdef = pgScalar(`
    SELECT prosecdef::text
    FROM pg_proc
    WHERE oid = '${expireFn}'::regprocedure
  `);
  assert(
    expireProsecdef === "t" || expireProsecdef === "true",
    `expire_stale_orders must be SECURITY DEFINER, saw '${expireProsecdef}'.`,
  );
  const expireSearchPath = pgScalar(`
    SELECT coalesce(array_to_string(proconfig, ','), '')
    FROM pg_proc
    WHERE oid = '${expireFn}'::regprocedure
  `);
  assert(
    expireSearchPath.toLowerCase().includes("search_path=public") ||
      expireSearchPath.toLowerCase().includes("search_path = public"),
    `expire_stale_orders must pin search_path, saw '${expireSearchPath}'.`,
  );
  const expirePublicExec = pgScalar(`
    SELECT has_function_privilege('public', '${expireFn}', 'EXECUTE')::text
  `);
  assert(
    expirePublicExec === "f" || expirePublicExec === "false",
    `PUBLIC must not EXECUTE expire_stale_orders, saw '${expirePublicExec}'.`,
  );
  const expireAnonExec = pgScalar(`
    SELECT has_function_privilege('anon', '${expireFn}', 'EXECUTE')::text
  `);
  assert(
    expireAnonExec === "f" || expireAnonExec === "false",
    `anon must not EXECUTE expire_stale_orders, saw '${expireAnonExec}'.`,
  );
  const expireAuthExec = pgScalar(`
    SELECT has_function_privilege('authenticated', '${expireFn}', 'EXECUTE')::text
  `);
  assert(
    expireAuthExec === "f" || expireAuthExec === "false",
    `authenticated must not EXECUTE expire_stale_orders, saw '${expireAuthExec}'.`,
  );
  const expireServiceExec = pgScalar(`
    SELECT has_function_privilege('service_role', '${expireFn}', 'EXECUTE')::text
  `);
  assert(
    expireServiceExec === "t" || expireServiceExec === "true",
    `service_role must EXECUTE expire_stale_orders, saw '${expireServiceExec}'.`,
  );
  const expireOverloads = pgScalar(`
    SELECT COUNT(*)::text
    FROM pg_proc
    WHERE proname = 'expire_stale_orders'
      AND pronamespace = 'public'::regnamespace
  `);
  assert(expireOverloads === "1", `Expected exactly one expire_stale_orders overload, saw ${expireOverloads}.`);

  const p3b4Email = `p3b4expiry.${stamp}@earthhitta.test`;
  const p3b4Password = "ritual-test-pass";
  const { data: p3b4Auth, error: p3b4AuthError } = await admin.auth.admin.createUser({
    email: p3b4Email,
    password: p3b4Password,
    email_confirm: true,
    user_metadata: { full_name: "P3B4 Expiry Fixture" },
  });
  assert(!p3b4AuthError && p3b4Auth.user, p3b4AuthError?.message ?? "Could not create 3B.4 expiry fixture user.");
  created.push(p3b4Auth.user.id);

  const p3b4Buyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: p3b4SignInError } = await p3b4Buyer.auth.signInWithPassword({
    email: p3b4Email,
    password: p3b4Password,
  });
  assert(!p3b4SignInError, p3b4SignInError?.message ?? "3B.4 expiry fixture sign-in failed.");
  const { data: p3b4Cart, error: p3b4CartError } = await p3b4Buyer
    .from("carts")
    .select("id")
    .eq("user_id", p3b4Auth.user.id)
    .single();
  assert(!p3b4CartError && p3b4Cart, p3b4CartError?.message ?? "3B.4 expiry fixture cart missing.");

  const p3b4LineQty = 7;
  await admin.from("products").update({ stock: Math.max(startingStock, 80) }).eq("id", productId);

  async function placeP3b4Order(keySuffix, quantity = p3b4LineQty) {
    assert(
      quantity * 3200 >= 19900,
      `3B.4 expiry fixture qty ${quantity} is below the ₹199 minimum for Mindful Herbal Tea.`,
    );
    await admin.from("order_attempts").delete().eq("user_id", p3b4Auth.user.id);
    await p3b4Buyer.from("cart_items").delete().eq("cart_id", p3b4Cart.id);
    await p3b4Buyer.from("cart_items").insert({
      cart_id: p3b4Cart.id,
      product_id: productId,
      quantity,
    });
    const { data: id, error } = await p3b4Buyer.rpc("place_order", {
      ...address,
      p_phone: "9000000094",
      p_idempotency_key: `p3-3b4-${stamp}-${keySuffix}`,
    });
    assert(!error && id, error?.message ?? `Could not place 3B.4 expiry order ${keySuffix}.`);
    return id;
  }

  function p3b4MinutesAgoIso(minutes) {
    return new Date(Date.now() - minutes * 60 * 1000).toISOString();
  }

  // Unpaid place_order enqueues nothing (confirmation/failed/expired).
  const unpaidPlaceId = await placeP3b4Order("unpaid-place");
  const { data: unpaidPlaceMail, error: unpaidPlaceMailError } = await admin
    .from("email_outbox")
    .select("id, template, idempotency_key")
    .eq("order_id", unpaidPlaceId);
  assert(!unpaidPlaceMailError, unpaidPlaceMailError?.message ?? "Could not read outbox after unpaid place_order.");
  assert(
    (unpaidPlaceMail ?? []).length === 0,
    `unpaid place_order must enqueue no mail, saw ${JSON.stringify(unpaidPlaceMail)}.`,
  );

  // Stale unpaid → expired enqueues order_expired once; second run is idempotent.
  const staleUnpaidId = await placeP3b4Order("stale-unpaid");
  await admin.from("orders").update({ created_at: p3b4MinutesAgoIso(31) }).eq("id", staleUnpaidId);
  const { data: stockBeforeStaleUnpaid } = await admin.from("products").select("stock").eq("id", productId).single();
  const { data: expireStaleUnpaid, error: expireStaleUnpaidError } = await admin.rpc("expire_stale_orders");
  assert(!expireStaleUnpaidError, expireStaleUnpaidError?.message ?? "expire_stale_orders failed for stale-unpaid.");
  assert(
    (expireStaleUnpaid?.[0]?.expired_count ?? 0) >= 1,
    `stale-unpaid expired_count should be >= 1, saw ${expireStaleUnpaid?.[0]?.expired_count}.`,
  );
  const { data: staleUnpaidRow } = await admin
    .from("orders")
    .select("status, payment_status")
    .eq("id", staleUnpaidId)
    .single();
  assert(staleUnpaidRow?.status === "expired", `stale-unpaid should be expired, got ${staleUnpaidRow?.status}.`);
  const { data: stockAfterStaleUnpaid } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterStaleUnpaid.stock === stockBeforeStaleUnpaid.stock + p3b4LineQty,
    `stale-unpaid stock should rise by ${p3b4LineQty}, was ${stockBeforeStaleUnpaid.stock}, now ${stockAfterStaleUnpaid.stock}.`,
  );
  const staleUnpaidKey = `order:${staleUnpaidId}:expired`;
  const { data: staleUnpaidMail, error: staleUnpaidMailError } = await admin
    .from("email_outbox")
    .select("id, template, idempotency_key, to_email, payload")
    .eq("idempotency_key", staleUnpaidKey);
  assert(!staleUnpaidMailError, staleUnpaidMailError?.message ?? "Could not read stale-unpaid outbox.");
  assert(
    (staleUnpaidMail ?? []).length === 1,
    `stale-unpaid must enqueue exactly 1 order_expired row, saw ${(staleUnpaidMail ?? []).length}.`,
  );
  assert(staleUnpaidMail[0].template === "order_expired", `stale-unpaid template ${staleUnpaidMail[0].template}.`);
  assert(
    staleUnpaidMail[0].to_email === p3b4Email,
    `stale-unpaid to_email should be fixture email, saw ${staleUnpaidMail[0].to_email}.`,
  );

  const { data: expireStaleUnpaidAgain, error: expireStaleUnpaidAgainError } = await admin.rpc("expire_stale_orders");
  assert(
    !expireStaleUnpaidAgainError,
    expireStaleUnpaidAgainError?.message ?? "Second expire_stale_orders failed for stale-unpaid.",
  );
  assert(
    (expireStaleUnpaidAgain?.[0]?.expired_count ?? 0) === 0,
    `second expire for stale-unpaid should return 0, saw ${expireStaleUnpaidAgain?.[0]?.expired_count}.`,
  );
  const { data: staleUnpaidMailAgain, error: staleUnpaidMailAgainError } = await admin
    .from("email_outbox")
    .select("id")
    .eq("idempotency_key", staleUnpaidKey);
  assert(!staleUnpaidMailAgainError, staleUnpaidMailAgainError?.message ?? "Could not re-read stale-unpaid outbox.");
  assert(
    (staleUnpaidMailAgain ?? []).length === 1,
    `second expire must not insert another expired mail, saw ${(staleUnpaidMailAgain ?? []).length}.`,
  );
  const { data: stockAfterStaleUnpaidAgain } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterStaleUnpaidAgain.stock === stockAfterStaleUnpaid.stock,
    `second expire must not restore stock again, was ${stockAfterStaleUnpaid.stock}, now ${stockAfterStaleUnpaidAgain.stock}.`,
  );

  // Stale failed → expired also enqueues order_expired.
  const staleFailedId = await placeP3b4Order("stale-failed");
  await admin
    .from("orders")
    .update({ payment_status: "failed", created_at: p3b4MinutesAgoIso(35) })
    .eq("id", staleFailedId);
  const { error: expireStaleFailedError } = await admin.rpc("expire_stale_orders");
  assert(!expireStaleFailedError, expireStaleFailedError?.message ?? "expire_stale_orders failed for stale-failed.");
  const { data: staleFailedMail, error: staleFailedMailError } = await admin
    .from("email_outbox")
    .select("id, template")
    .eq("idempotency_key", `order:${staleFailedId}:expired`);
  assert(!staleFailedMailError, staleFailedMailError?.message ?? "Could not read stale-failed outbox.");
  assert(
    (staleFailedMail ?? []).length === 1 && staleFailedMail[0].template === "order_expired",
    `stale-failed must enqueue order_expired once, saw ${JSON.stringify(staleFailedMail)}.`,
  );

  // Paid / cancelled / non-stale never get expired mail.
  const paidOldMailId = await placeP3b4Order("paid-old-mail");
  await admin
    .from("orders")
    .update({ payment_status: "paid", created_at: p3b4MinutesAgoIso(45) })
    .eq("id", paidOldMailId);
  const cancelledOldId = await placeP3b4Order("cancelled-old");
  await admin
    .from("orders")
    .update({ status: "cancelled", created_at: p3b4MinutesAgoIso(45) })
    .eq("id", cancelledOldId);
  const youngUnpaidId = await placeP3b4Order("young-unpaid");
  await admin.from("orders").update({ created_at: p3b4MinutesAgoIso(10) }).eq("id", youngUnpaidId);

  const { data: stockBeforeNonExpire } = await admin.from("products").select("stock").eq("id", productId).single();
  const { error: expireNonTargetsError } = await admin.rpc("expire_stale_orders");
  assert(!expireNonTargetsError, expireNonTargetsError?.message ?? "expire_stale_orders failed for non-targets.");
  const { data: stockAfterNonExpire } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterNonExpire.stock === stockBeforeNonExpire.stock,
    `paid/cancelled/young expire must not change stock, was ${stockBeforeNonExpire.stock}, now ${stockAfterNonExpire.stock}.`,
  );

  for (const [label, id] of [
    ["paid-old-mail", paidOldMailId],
    ["cancelled-old", cancelledOldId],
    ["young-unpaid", youngUnpaidId],
  ]) {
    const { data: rows, error } = await admin
      .from("email_outbox")
      .select("id")
      .eq("idempotency_key", `order:${id}:expired`);
    assert(!error, error?.message ?? `Could not read outbox for ${label}.`);
    assert((rows ?? []).length === 0, `${label} must not receive order_expired mail.`);
  }
  const { data: paidOldMailRow } = await admin
    .from("orders")
    .select("status, payment_status, expired_at")
    .eq("id", paidOldMailId)
    .single();
  assert(paidOldMailRow?.status === "placed", `paid-old-mail should stay placed, got ${paidOldMailRow?.status}.`);
  assert(paidOldMailRow?.payment_status === "paid", `paid-old-mail payment ${paidOldMailRow?.payment_status}.`);
  assert(!paidOldMailRow?.expired_at, "paid-old-mail must not set expired_at.");

  // Enqueue conflict (pre-seeded idempotency key) still expires + restores stock once.
  const conflictId = await placeP3b4Order("enqueue-conflict");
  await admin.from("orders").update({ created_at: p3b4MinutesAgoIso(40) }).eq("id", conflictId);
  const conflictKey = `order:${conflictId}:expired`;
  const { error: conflictSeedError } = await admin.from("email_outbox").insert({
    template: "order_expired",
    to_email: p3b4Email,
    order_id: conflictId,
    idempotency_key: conflictKey,
    payload: { orderId: conflictId, seeded: true },
    status: "queued",
    attempts: 0,
  });
  assert(!conflictSeedError, conflictSeedError?.message ?? "Could not seed conflicting expired outbox row.");
  const { data: stockBeforeConflict } = await admin.from("products").select("stock").eq("id", productId).single();
  const { data: expireConflict, error: expireConflictError } = await admin.rpc("expire_stale_orders");
  assert(!expireConflictError, expireConflictError?.message ?? "expire_stale_orders failed for enqueue-conflict.");
  assert(
    (expireConflict?.[0]?.expired_count ?? 0) >= 1,
    `enqueue-conflict expired_count should be >= 1, saw ${expireConflict?.[0]?.expired_count}.`,
  );
  const { data: conflictRow } = await admin.from("orders").select("status").eq("id", conflictId).single();
  assert(conflictRow?.status === "expired", `enqueue-conflict should be expired, got ${conflictRow?.status}.`);
  const { data: stockAfterConflict } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterConflict.stock === stockBeforeConflict.stock + p3b4LineQty,
    `enqueue-conflict stock should rise by ${p3b4LineQty}, was ${stockBeforeConflict.stock}, now ${stockAfterConflict.stock}.`,
  );
  const { data: conflictMail, error: conflictMailError } = await admin
    .from("email_outbox")
    .select("id")
    .eq("idempotency_key", conflictKey);
  assert(!conflictMailError, conflictMailError?.message ?? "Could not read conflict outbox.");
  assert(
    (conflictMail ?? []).length === 1,
    `enqueue conflict must keep exactly 1 outbox row, saw ${(conflictMail ?? []).length}.`,
  );

  // Enqueue failure (blank email → to_email required) must not abort stock restore.
  const failEnqueueId = await placeP3b4Order("enqueue-fail");
  await admin
    .from("orders")
    .update({ email: " ", created_at: p3b4MinutesAgoIso(40) })
    .eq("id", failEnqueueId);
  const { data: stockBeforeFailEnqueue } = await admin.from("products").select("stock").eq("id", productId).single();
  const { data: expireFailEnqueue, error: expireFailEnqueueError } = await admin.rpc("expire_stale_orders");
  assert(
    !expireFailEnqueueError,
    expireFailEnqueueError?.message ?? "expire_stale_orders failed for enqueue-fail.",
  );
  assert(
    (expireFailEnqueue?.[0]?.expired_count ?? 0) >= 1,
    `enqueue-fail expired_count should be >= 1, saw ${expireFailEnqueue?.[0]?.expired_count}.`,
  );
  const { data: failEnqueueRow } = await admin
    .from("orders")
    .select("status, expired_at")
    .eq("id", failEnqueueId)
    .single();
  assert(failEnqueueRow?.status === "expired", `enqueue-fail should be expired, got ${failEnqueueRow?.status}.`);
  assert(failEnqueueRow?.expired_at, "enqueue-fail should set expired_at.");
  const { data: stockAfterFailEnqueue } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterFailEnqueue.stock === stockBeforeFailEnqueue.stock + p3b4LineQty,
    `enqueue-fail stock should rise by ${p3b4LineQty}, was ${stockBeforeFailEnqueue.stock}, now ${stockAfterFailEnqueue.stock}.`,
  );
  const { data: failEnqueueMail, error: failEnqueueMailError } = await admin
    .from("email_outbox")
    .select("id")
    .eq("idempotency_key", `order:${failEnqueueId}:expired`);
  assert(!failEnqueueMailError, failEnqueueMailError?.message ?? "Could not read enqueue-fail outbox.");
  assert(
    (failEnqueueMail ?? []).length === 0,
    `enqueue-fail must not leave an outbox row, saw ${(failEnqueueMail ?? []).length}.`,
  );

  const p3b4OrderIds = [
    unpaidPlaceId,
    staleUnpaidId,
    staleFailedId,
    paidOldMailId,
    cancelledOldId,
    youngUnpaidId,
    conflictId,
    failEnqueueId,
  ];
  await admin.from("email_outbox").delete().in("order_id", p3b4OrderIds);
  await admin
    .from("email_outbox")
    .delete()
    .in(
      "idempotency_key",
      p3b4OrderIds.map((id) => `order:${id}:expired`),
    );
  await admin.from("orders").delete().in("id", p3b4OrderIds);
  await p3b4Buyer.from("cart_items").delete().eq("cart_id", p3b4Cart.id);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);

  // Phase 3 PR 3C.1: customer_addresses schema, one-default invariant, owner-only RLS, set_default RPC.
  const setDefaultAddressFn = "public.set_default_customer_address(uuid)";
  const setDefaultProsecdef = pgScalar(`
    SELECT prosecdef::text
    FROM pg_proc
    WHERE oid = '${setDefaultAddressFn}'::regprocedure
  `);
  assert(
    setDefaultProsecdef === "t" || setDefaultProsecdef === "true",
    `set_default_customer_address must be SECURITY DEFINER, saw '${setDefaultProsecdef}'.`,
  );
  const setDefaultSearchPath = pgScalar(`
    SELECT coalesce(array_to_string(proconfig, ','), '')
    FROM pg_proc
    WHERE oid = '${setDefaultAddressFn}'::regprocedure
  `);
  assert(
    setDefaultSearchPath.toLowerCase().includes("search_path=public") ||
      setDefaultSearchPath.toLowerCase().includes("search_path = public"),
    `set_default_customer_address must pin search_path, saw '${setDefaultSearchPath}'.`,
  );
  const setDefaultPublicExec = pgScalar(`
    SELECT has_function_privilege('public', '${setDefaultAddressFn}', 'EXECUTE')::text
  `);
  assert(
    setDefaultPublicExec === "f" || setDefaultPublicExec === "false",
    `PUBLIC must not EXECUTE set_default_customer_address, saw '${setDefaultPublicExec}'.`,
  );
  const setDefaultAnonExec = pgScalar(`
    SELECT has_function_privilege('anon', '${setDefaultAddressFn}', 'EXECUTE')::text
  `);
  assert(
    setDefaultAnonExec === "f" || setDefaultAnonExec === "false",
    `anon must not EXECUTE set_default_customer_address, saw '${setDefaultAnonExec}'.`,
  );
  const setDefaultAuthExec = pgScalar(`
    SELECT has_function_privilege('authenticated', '${setDefaultAddressFn}', 'EXECUTE')::text
  `);
  assert(
    setDefaultAuthExec === "t" || setDefaultAuthExec === "true",
    `authenticated must EXECUTE set_default_customer_address, saw '${setDefaultAuthExec}'.`,
  );

  const clearDefaultsFn = "public.customer_addresses_clear_other_defaults()";
  const clearDefaultsPublicExec = pgScalar(`
    SELECT has_function_privilege('public', '${clearDefaultsFn}', 'EXECUTE')::text
  `);
  assert(
    clearDefaultsPublicExec === "f" || clearDefaultsPublicExec === "false",
    `PUBLIC must not EXECUTE customer_addresses_clear_other_defaults, saw '${clearDefaultsPublicExec}'.`,
  );
  const clearDefaultsAnonExec = pgScalar(`
    SELECT has_function_privilege('anon', '${clearDefaultsFn}', 'EXECUTE')::text
  `);
  assert(
    clearDefaultsAnonExec === "f" || clearDefaultsAnonExec === "false",
    `anon must not EXECUTE customer_addresses_clear_other_defaults, saw '${clearDefaultsAnonExec}'.`,
  );
  const clearDefaultsAuthExec = pgScalar(`
    SELECT has_function_privilege('authenticated', '${clearDefaultsFn}', 'EXECUTE')::text
  `);
  assert(
    clearDefaultsAuthExec === "f" || clearDefaultsAuthExec === "false",
    `authenticated must not EXECUTE customer_addresses_clear_other_defaults, saw '${clearDefaultsAuthExec}'.`,
  );

  const updatedAtFn = "public.set_customer_addresses_updated_at()";
  const updatedAtPublicExec = pgScalar(`
    SELECT has_function_privilege('public', '${updatedAtFn}', 'EXECUTE')::text
  `);
  assert(
    updatedAtPublicExec === "f" || updatedAtPublicExec === "false",
    `PUBLIC must not EXECUTE set_customer_addresses_updated_at, saw '${updatedAtPublicExec}'.`,
  );

  const addressTableExists = pgScalar(`
    SELECT to_regclass('public.customer_addresses') IS NOT NULL
  `);
  assert(
    addressTableExists === "t" || addressTableExists === "true",
    "customer_addresses table must exist.",
  );
  const addressRls = pgScalar(`
    SELECT relrowsecurity::text
    FROM pg_class
    WHERE oid = 'public.customer_addresses'::regclass
  `);
  assert(
    addressRls === "t" || addressRls === "true",
    `customer_addresses must enable RLS, saw '${addressRls}'.`,
  );
  const oneDefaultIndex = pgScalar(`
    SELECT indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'customer_addresses_one_default_per_user'
  `);
  assert(
    /unique/i.test(oneDefaultIndex) && /is_default/i.test(oneDefaultIndex),
    `customer_addresses_one_default_per_user must be a partial unique index on is_default, saw '${oneDefaultIndex}'.`,
  );
  const phoneCheck = pgScalar(`
    SELECT pg_get_constraintdef(oid)
    FROM pg_constraint
    WHERE conrelid = 'public.customer_addresses'::regclass
      AND conname = 'customer_addresses_phone_digits_chk'
  `);
  assert(
    />= 10/.test(phoneCheck),
    `customer_addresses_phone_digits_chk must require >= 10 digits, saw '${phoneCheck}'.`,
  );

  const buyerUserId = created[0];
  const otherUserId = created[1];
  const addressBase = {
    label: "Home",
    full_name: "Buyer Test",
    line1: "12 Spice Lane",
    city: "Kochi",
    region: "Kerala",
    postal_code: "682001",
    country: "India",
    phone: "9000000001",
    is_default: false,
  };

  const shortPhoneInsert = await buyer.from("customer_addresses").insert({
    ...addressBase,
    user_id: buyerUserId,
    phone: "123456789",
  });
  assert(shortPhoneInsert.error, "Phone with fewer than 10 digits must be rejected.");
  assert(
    /phone|check|digits|violates/i.test(String(shortPhoneInsert.error.message)),
    `Short-phone error should mention the check, got: ${shortPhoneInsert.error.message}`,
  );

  const blankLabelInsert = await buyer.from("customer_addresses").insert({
    ...addressBase,
    user_id: buyerUserId,
    label: "   ",
  });
  assert(blankLabelInsert.error, "Blank label must be rejected.");

  const { data: ownAddress, error: ownAddressError } = await buyer
    .from("customer_addresses")
    .insert({
      ...addressBase,
      user_id: buyerUserId,
      label: "Home",
      is_default: true,
    })
    .select("id, user_id, is_default, phone, label")
    .single();
  assert(!ownAddressError && ownAddress, ownAddressError?.message ?? "Owner insert of customer_addresses failed.");
  assert(ownAddress.user_id === buyerUserId, "Inserted address user_id mismatch.");
  assert(ownAddress.is_default === true, "First owner address should stay default.");
  assert(ownAddress.phone === "9000000001", `Phone mismatch, saw ${ownAddress.phone}.`);

  const { data: secondAddress, error: secondAddressError } = await buyer
    .from("customer_addresses")
    .insert({
      ...addressBase,
      user_id: buyerUserId,
      label: "Studio",
      phone: "+91 90000 00002",
      is_default: true,
    })
    .select("id, is_default, label")
    .single();
  assert(
    !secondAddressError && secondAddress,
    secondAddressError?.message ?? "Second owner insert with is_default failed.",
  );
  assert(secondAddress.is_default === true, "Newly defaulted address should be default.");
  const { data: buyerDefaults, error: buyerDefaultsError } = await buyer
    .from("customer_addresses")
    .select("id, is_default, label")
    .eq("user_id", buyerUserId)
    .eq("is_default", true);
  assert(!buyerDefaultsError, buyerDefaultsError?.message ?? "Could not list default addresses.");
  assert(
    (buyerDefaults ?? []).length === 1,
    `Owner must have exactly one default, saw ${(buyerDefaults ?? []).length}.`,
  );
  assert(
    buyerDefaults[0].id === secondAddress.id,
    "Clear-other-defaults trigger must leave only the newest default.",
  );
  const { data: firstAfterDefault } = await buyer
    .from("customer_addresses")
    .select("id, is_default")
    .eq("id", ownAddress.id)
    .single();
  assert(firstAfterDefault?.is_default === false, "Previous default must be cleared by the trigger.");

  const { data: thirdAddress, error: thirdAddressError } = await buyer
    .from("customer_addresses")
    .insert({
      ...addressBase,
      user_id: buyerUserId,
      label: "Warehouse",
      phone: "9000000003",
      is_default: false,
    })
    .select("id, is_default")
    .single();
  assert(!thirdAddressError && thirdAddress, thirdAddressError?.message ?? "Third owner insert failed.");

  const { error: setDefaultError } = await buyer.rpc("set_default_customer_address", {
    p_address_id: thirdAddress.id,
  });
  assert(!setDefaultError, setDefaultError?.message ?? "Owner set_default_customer_address failed.");
  const { data: afterSetDefault, error: afterSetDefaultError } = await buyer
    .from("customer_addresses")
    .select("id, is_default")
    .eq("user_id", buyerUserId)
    .order("created_at", { ascending: true });
  assert(!afterSetDefaultError, afterSetDefaultError?.message ?? "Could not re-list addresses after set-default.");
  const defaultsAfterRpc = (afterSetDefault ?? []).filter((row) => row.is_default);
  assert(defaultsAfterRpc.length === 1, `RPC must leave one default, saw ${defaultsAfterRpc.length}.`);
  assert(defaultsAfterRpc[0].id === thirdAddress.id, "RPC must mark the requested address as default.");

  const { data: updatedOwn, error: updateOwnError } = await buyer
    .from("customer_addresses")
    .update({ line1: "99 Garden Road", city: "Alleppey" })
    .eq("id", ownAddress.id)
    .select("id, line1, city, updated_at, created_at")
    .single();
  assert(!updateOwnError && updatedOwn, updateOwnError?.message ?? "Owner update failed.");
  assert(updatedOwn.line1 === "99 Garden Road", `line1 not updated, saw ${updatedOwn.line1}.`);
  assert(updatedOwn.city === "Alleppey", `city not updated, saw ${updatedOwn.city}.`);
  assert(
    new Date(updatedOwn.updated_at).getTime() >= new Date(updatedOwn.created_at).getTime(),
    "updated_at trigger should keep updated_at at or after created_at.",
  );

  const { data: buyerListed, error: buyerListedError } = await buyer
    .from("customer_addresses")
    .select("id")
    .eq("user_id", buyerUserId);
  assert(!buyerListedError, buyerListedError?.message ?? "Owner select failed.");
  assert((buyerListed ?? []).length === 3, `Owner should see 3 rows, saw ${(buyerListed ?? []).length}.`);

  const { data: otherSeesBuyer, error: otherSeesBuyerError } = await other
    .from("customer_addresses")
    .select("id, full_name, phone")
    .eq("user_id", buyerUserId);
  assert(
    otherSeesBuyerError || (otherSeesBuyer ?? []).length === 0,
    "Another signed-in user can read the owner's customer_addresses.",
  );
  const otherInsertAsBuyer = await other.from("customer_addresses").insert({
    ...addressBase,
    user_id: buyerUserId,
    label: "Hijack",
    phone: "9000000099",
  });
  assert(otherInsertAsBuyer.error, "Another user can insert a row with the owner's user_id.");
  const otherUpdateBuyer = await other
    .from("customer_addresses")
    .update({ line1: "Hacked Lane" })
    .eq("id", ownAddress.id)
    .select("id");
  assert(
    otherUpdateBuyer.error || (otherUpdateBuyer.data ?? []).length === 0,
    "Another user can update the owner's customer_addresses.",
  );
  const { data: line1AfterOtherUpdate } = await buyer
    .from("customer_addresses")
    .select("line1")
    .eq("id", ownAddress.id)
    .single();
  assert(
    line1AfterOtherUpdate?.line1 === "99 Garden Road",
    "Owner line1 changed after a foreign update attempt.",
  );
  const otherDeleteBuyer = await other.from("customer_addresses").delete().eq("id", ownAddress.id).select("id");
  assert(
    otherDeleteBuyer.error || (otherDeleteBuyer.data ?? []).length === 0,
    "Another user can delete the owner's customer_addresses.",
  );
  const { data: addressStillOwned } = await buyer
    .from("customer_addresses")
    .select("id")
    .eq("id", ownAddress.id)
    .maybeSingle();
  assert(addressStillOwned?.id === ownAddress.id, "Owner row was removed by a foreign delete attempt.");

  const otherSetDefault = await other.rpc("set_default_customer_address", {
    p_address_id: ownAddress.id,
  });
  assert(otherSetDefault.error, "Another user can set_default on the owner's address.");
  assert(
    /Address not found|not authenticated|permission denied|42501|P0001/i.test(String(otherSetDefault.error.message)),
    `Foreign set_default error should deny ownership, got: ${otherSetDefault.error.message}`,
  );

  const strangerInsertAsBuyer = await stranger.from("customer_addresses").insert({
    ...addressBase,
    user_id: buyerUserId,
    label: "Stranger hijack",
    phone: "9000000088",
  });
  assert(strangerInsertAsBuyer.error, "Stranger can insert under the owner's user_id.");
  const { data: strangerSeesBuyer } = await stranger
    .from("customer_addresses")
    .select("id")
    .eq("user_id", buyerUserId);
  assert((strangerSeesBuyer ?? []).length === 0, "Stranger can select the owner's addresses.");

  const { data: otherOwnAddress, error: otherOwnAddressError } = await other
    .from("customer_addresses")
    .insert({
      ...addressBase,
      user_id: otherUserId,
      label: "Other Home",
      phone: "9111111111",
      is_default: true,
    })
    .select("id, user_id, is_default")
    .single();
  assert(
    !otherOwnAddressError && otherOwnAddress,
    otherOwnAddressError?.message ?? "Other user could not insert their own address.",
  );
  assert(otherOwnAddress.user_id === otherUserId, "Other address user_id mismatch.");
  const { data: buyerSeesOther } = await buyer
    .from("customer_addresses")
    .select("id")
    .eq("id", otherOwnAddress.id);
  assert((buyerSeesOther ?? []).length === 0, "Owner can select another user's address by id.");

  const anonAddressSelect = await anonClient.from("customer_addresses").select("id, phone").limit(5);
  assert(
    anonAddressSelect.error || (anonAddressSelect.data ?? []).length === 0,
    "Anonymous visitors can read customer_addresses.",
  );
  const anonAddressInsert = await anonClient.from("customer_addresses").insert({
    ...addressBase,
    user_id: buyerUserId,
    label: "Anon",
    phone: "9000000077",
  });
  assert(anonAddressInsert.error, "Anonymous visitors can insert customer_addresses.");
  const anonAddressUpdate = await anonClient
    .from("customer_addresses")
    .update({ line1: "Anon Lane" })
    .eq("id", ownAddress.id)
    .select("id");
  assert(
    anonAddressUpdate.error || (anonAddressUpdate.data ?? []).length === 0,
    "Anonymous visitors can update customer_addresses.",
  );
  const anonAddressDelete = await anonClient
    .from("customer_addresses")
    .delete()
    .eq("id", ownAddress.id)
    .select("id");
  assert(
    anonAddressDelete.error || (anonAddressDelete.data ?? []).length === 0,
    "Anonymous visitors can delete customer_addresses.",
  );
  const anonSetDefault = await anonClient.rpc("set_default_customer_address", {
    p_address_id: ownAddress.id,
  });
  assert(anonSetDefault.error, "anon must not call set_default_customer_address.");
  assert(
    /permission denied|not granted|403|42501|Not authenticated|JWT/i.test(String(anonSetDefault.error.message)),
    `anon set_default error should be permission/auth denied, got: ${anonSetDefault.error.message}`,
  );

  const { data: deletedOwn, error: deleteOwnError } = await buyer
    .from("customer_addresses")
    .delete()
    .eq("id", ownAddress.id)
    .select("id")
    .single();
  assert(!deleteOwnError && deletedOwn?.id === ownAddress.id, deleteOwnError?.message ?? "Owner delete failed.");
  const { data: afterOwnerDelete } = await buyer
    .from("customer_addresses")
    .select("id")
    .eq("user_id", buyerUserId);
  assert(
    (afterOwnerDelete ?? []).length === 2,
    `Owner should have 2 rows after deleting one, saw ${(afterOwnerDelete ?? []).length}.`,
  );

  await admin.from("customer_addresses").delete().in("user_id", [buyerUserId, otherUserId]);

  // Phase 3 PR 3C.3: wishlist_items schema, unique (user_id, product_id), owner-only RLS, stock unchanged.
  const wishlistTableExists = pgScalar(`
    SELECT to_regclass('public.wishlist_items') IS NOT NULL
  `);
  assert(
    wishlistTableExists === "t" || wishlistTableExists === "true",
    "wishlist_items table must exist.",
  );
  const wishlistRls = pgScalar(`
    SELECT relrowsecurity::text
    FROM pg_class
    WHERE oid = 'public.wishlist_items'::regclass
  `);
  assert(
    wishlistRls === "t" || wishlistRls === "true",
    `wishlist_items must enable RLS, saw '${wishlistRls}'.`,
  );
  const wishlistUnique = pgScalar(`
    SELECT pg_get_constraintdef(oid)
    FROM pg_constraint
    WHERE conrelid = 'public.wishlist_items'::regclass
      AND contype = 'u'
      AND conname = 'wishlist_items_user_id_product_id_key'
  `);
  assert(
    /user_id/i.test(wishlistUnique) && /product_id/i.test(wishlistUnique),
    `wishlist_items must unique (user_id, product_id), saw '${wishlistUnique}'.`,
  );
  const wishlistUserCreatedIndex = pgScalar(`
    SELECT indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'wishlist_items_user_created_idx'
  `);
  assert(
    /user_id/i.test(wishlistUserCreatedIndex) && /created_at/i.test(wishlistUserCreatedIndex),
    `wishlist_items_user_created_idx must index (user_id, created_at), saw '${wishlistUserCreatedIndex}'.`,
  );
  const wishlistUpdatePolicyCount = Number(
    pgScalar(`
      SELECT count(*)::text
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'wishlist_items'
        AND cmd = 'UPDATE'
    `),
  );
  assert(
    wishlistUpdatePolicyCount === 0,
    `wishlist_items must have no UPDATE policy, saw ${wishlistUpdatePolicyCount}.`,
  );
  const wishlistAnonSelect = pgScalar(`
    SELECT has_table_privilege('anon', 'public.wishlist_items', 'SELECT')::text
  `);
  assert(
    wishlistAnonSelect === "f" || wishlistAnonSelect === "false",
    `anon must not SELECT wishlist_items, saw '${wishlistAnonSelect}'.`,
  );
  const wishlistAnonInsert = pgScalar(`
    SELECT has_table_privilege('anon', 'public.wishlist_items', 'INSERT')::text
  `);
  assert(
    wishlistAnonInsert === "f" || wishlistAnonInsert === "false",
    `anon must not INSERT wishlist_items, saw '${wishlistAnonInsert}'.`,
  );
  const wishlistAnonDelete = pgScalar(`
    SELECT has_table_privilege('anon', 'public.wishlist_items', 'DELETE')::text
  `);
  assert(
    wishlistAnonDelete === "f" || wishlistAnonDelete === "false",
    `anon must not DELETE wishlist_items, saw '${wishlistAnonDelete}'.`,
  );
  const wishlistAuthSelect = pgScalar(`
    SELECT has_table_privilege('authenticated', 'public.wishlist_items', 'SELECT')::text
  `);
  assert(
    wishlistAuthSelect === "t" || wishlistAuthSelect === "true",
    `authenticated must SELECT wishlist_items, saw '${wishlistAuthSelect}'.`,
  );

  const { data: stockBeforeWishlist } = await admin
    .from("products")
    .select("stock")
    .eq("id", productId)
    .single();
  assert(stockBeforeWishlist, "Could not read product stock before wishlist checks.");
  const stockAtWishlistStart = stockBeforeWishlist.stock;
  const { data: variantsBeforeWishlist, error: variantsBeforeWishlistError } = await admin
    .from("product_variants")
    .select("id, sku, price_cents, active, sort_order")
    .eq("product_id", productId)
    .order("id", { ascending: true });
  assert(!variantsBeforeWishlistError, variantsBeforeWishlistError?.message ?? "Could not list variants before wishlist.");
  const variantSnapshotBefore = JSON.stringify(variantsBeforeWishlist ?? []);

  const { data: ownWishlist, error: ownWishlistError } = await buyer
    .from("wishlist_items")
    .insert({
      user_id: buyerUserId,
      product_id: productId,
    })
    .select("id, user_id, product_id")
    .single();
  assert(!ownWishlistError && ownWishlist, ownWishlistError?.message ?? "Owner insert of wishlist_items failed.");
  assert(ownWishlist.user_id === buyerUserId, "Inserted wishlist user_id mismatch.");
  assert(ownWishlist.product_id === productId, "Inserted wishlist product_id mismatch.");

  const duplicateWishlist = await buyer.from("wishlist_items").insert({
    user_id: buyerUserId,
    product_id: productId,
  });
  assert(duplicateWishlist.error, "Duplicate (user_id, product_id) wishlist insert must be rejected.");
  assert(
    /duplicate|unique|23505/i.test(String(duplicateWishlist.error.message)),
    `Duplicate wishlist error should mention unique/duplicate, got: ${duplicateWishlist.error.message}`,
  );

  const { data: buyerWishlistListed, error: buyerWishlistListedError } = await buyer
    .from("wishlist_items")
    .select("id, product_id, created_at")
    .eq("user_id", buyerUserId)
    .order("created_at", { ascending: false });
  assert(!buyerWishlistListedError, buyerWishlistListedError?.message ?? "Owner select of wishlist_items failed.");
  assert(
    (buyerWishlistListed ?? []).length === 1,
    `Owner should see 1 wishlist row, saw ${(buyerWishlistListed ?? []).length}.`,
  );
  assert(buyerWishlistListed[0].product_id === productId, "Owner wishlist product_id mismatch.");

  const wishlistUpdateAttempt = await buyer
    .from("wishlist_items")
    .update({ product_id: productId })
    .eq("id", ownWishlist.id)
    .select("id");
  assert(
    wishlistUpdateAttempt.error || (wishlistUpdateAttempt.data ?? []).length === 0,
    "Owner UPDATE on wishlist_items must be denied or a no-op under RLS.",
  );

  const { data: otherSeesWishlist, error: otherSeesWishlistError } = await other
    .from("wishlist_items")
    .select("id, product_id")
    .eq("user_id", buyerUserId);
  assert(
    otherSeesWishlistError || (otherSeesWishlist ?? []).length === 0,
    "Another signed-in user can read the owner's wishlist_items.",
  );
  const otherInsertAsBuyerWishlist = await other.from("wishlist_items").insert({
    user_id: buyerUserId,
    product_id: productId,
  });
  assert(otherInsertAsBuyerWishlist.error, "Another user can insert a wishlist row with the owner's user_id.");
  const otherDeleteBuyerWishlist = await other
    .from("wishlist_items")
    .delete()
    .eq("id", ownWishlist.id)
    .select("id");
  assert(
    otherDeleteBuyerWishlist.error || (otherDeleteBuyerWishlist.data ?? []).length === 0,
    "Another user can delete the owner's wishlist_items.",
  );
  const { data: wishlistStillOwned } = await buyer
    .from("wishlist_items")
    .select("id")
    .eq("id", ownWishlist.id)
    .maybeSingle();
  assert(wishlistStillOwned?.id === ownWishlist.id, "Owner wishlist row was removed by a foreign delete attempt.");

  const strangerInsertAsBuyerWishlist = await stranger.from("wishlist_items").insert({
    user_id: buyerUserId,
    product_id: productId,
  });
  assert(strangerInsertAsBuyerWishlist.error, "Stranger can insert under the owner's user_id on wishlist_items.");
  const { data: strangerSeesWishlist } = await stranger
    .from("wishlist_items")
    .select("id")
    .eq("user_id", buyerUserId);
  assert((strangerSeesWishlist ?? []).length === 0, "Stranger can select the owner's wishlist_items.");

  const { data: otherOwnWishlist, error: otherOwnWishlistError } = await other
    .from("wishlist_items")
    .insert({
      user_id: otherUserId,
      product_id: productId,
    })
    .select("id, user_id, product_id")
    .single();
  assert(
    !otherOwnWishlistError && otherOwnWishlist,
    otherOwnWishlistError?.message ?? "Other user could not insert their own wishlist row.",
  );
  assert(otherOwnWishlist.user_id === otherUserId, "Other wishlist user_id mismatch.");
  const { data: buyerSeesOtherWishlist } = await buyer
    .from("wishlist_items")
    .select("id")
    .eq("id", otherOwnWishlist.id);
  assert((buyerSeesOtherWishlist ?? []).length === 0, "Owner can select another user's wishlist row by id.");

  const anonWishlistSelect = await anonClient.from("wishlist_items").select("id, product_id").limit(5);
  assert(
    anonWishlistSelect.error || (anonWishlistSelect.data ?? []).length === 0,
    "Anonymous visitors can read wishlist_items.",
  );
  const anonWishlistInsert = await anonClient.from("wishlist_items").insert({
    user_id: buyerUserId,
    product_id: productId,
  });
  assert(anonWishlistInsert.error, "Anonymous visitors can insert wishlist_items.");
  const anonWishlistUpdate = await anonClient
    .from("wishlist_items")
    .update({ product_id: productId })
    .eq("id", ownWishlist.id)
    .select("id");
  assert(
    anonWishlistUpdate.error || (anonWishlistUpdate.data ?? []).length === 0,
    "Anonymous visitors can update wishlist_items.",
  );
  const anonWishlistDelete = await anonClient
    .from("wishlist_items")
    .delete()
    .eq("id", ownWishlist.id)
    .select("id");
  assert(
    anonWishlistDelete.error || (anonWishlistDelete.data ?? []).length === 0,
    "Anonymous visitors can delete wishlist_items.",
  );

  const { data: deletedWishlist, error: deleteWishlistError } = await buyer
    .from("wishlist_items")
    .delete()
    .eq("id", ownWishlist.id)
    .select("id")
    .single();
  assert(
    !deleteWishlistError && deletedWishlist?.id === ownWishlist.id,
    deleteWishlistError?.message ?? "Owner delete of wishlist_items failed.",
  );
  const { data: afterOwnerWishlistDelete } = await buyer
    .from("wishlist_items")
    .select("id")
    .eq("user_id", buyerUserId);
  assert(
    (afterOwnerWishlistDelete ?? []).length === 0,
    `Owner should have 0 wishlist rows after delete, saw ${(afterOwnerWishlistDelete ?? []).length}.`,
  );

  const { data: stockAfterWishlist } = await admin
    .from("products")
    .select("stock")
    .eq("id", productId)
    .single();
  assert(
    stockAfterWishlist?.stock === stockAtWishlistStart,
    `Wishlist add/remove changed product stock from ${stockAtWishlistStart} to ${stockAfterWishlist?.stock}.`,
  );
  const { data: variantsAfterWishlist, error: variantsAfterWishlistError } = await admin
    .from("product_variants")
    .select("id, sku, price_cents, active, sort_order")
    .eq("product_id", productId)
    .order("id", { ascending: true });
  assert(!variantsAfterWishlistError, variantsAfterWishlistError?.message ?? "Could not list variants after wishlist.");
  assert(
    JSON.stringify(variantsAfterWishlist ?? []) === variantSnapshotBefore,
    "Wishlist add/remove mutated product_variants rows.",
  );

  await admin.from("wishlist_items").delete().in("user_id", [buyerUserId, otherUserId]);

  // Phase 3 PR 3C.4: return_requests schema, eligibility RLS, admin RPCs, mark_order_returned once.
  const returnRequestsTableExists = pgScalar(`
    SELECT to_regclass('public.return_requests') IS NOT NULL
  `);
  assert(
    returnRequestsTableExists === "t" || returnRequestsTableExists === "true",
    "return_requests table must exist.",
  );
  const returnRequestsRls = pgScalar(`
    SELECT relrowsecurity::text
    FROM pg_class
    WHERE oid = 'public.return_requests'::regclass
  `);
  assert(
    returnRequestsRls === "t" || returnRequestsRls === "true",
    `return_requests must enable RLS, saw '${returnRequestsRls}'.`,
  );
  const oneOpenIndex = pgScalar(`
    SELECT indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'return_requests_one_open_per_order_idx'
  `);
  assert(
    /unique/i.test(oneOpenIndex) && /order_id/i.test(oneOpenIndex) && /status\s*=\s*'open'/i.test(oneOpenIndex),
    `return_requests_one_open_per_order_idx must be a partial unique index on open order_id, saw '${oneOpenIndex}'.`,
  );
  const returnRequestsAnonSelect = pgScalar(`
    SELECT has_table_privilege('anon', 'public.return_requests', 'SELECT')::text
  `);
  assert(
    returnRequestsAnonSelect === "f" || returnRequestsAnonSelect === "false",
    `anon must not SELECT return_requests, saw '${returnRequestsAnonSelect}'.`,
  );
  const returnRequestsAnonInsert = pgScalar(`
    SELECT has_table_privilege('anon', 'public.return_requests', 'INSERT')::text
  `);
  assert(
    returnRequestsAnonInsert === "f" || returnRequestsAnonInsert === "false",
    `anon must not INSERT return_requests, saw '${returnRequestsAnonInsert}'.`,
  );
  const returnRequestsUpdatePolicyCount = Number(
    pgScalar(`
      SELECT count(*)::text
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'return_requests'
        AND cmd = 'UPDATE'
    `),
  );
  assert(
    returnRequestsUpdatePolicyCount === 0,
    `return_requests must have no UPDATE policy, saw ${returnRequestsUpdatePolicyCount}.`,
  );
  const returnRequestsDeletePolicyCount = Number(
    pgScalar(`
      SELECT count(*)::text
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'return_requests'
        AND cmd = 'DELETE'
    `),
  );
  assert(
    returnRequestsDeletePolicyCount === 0,
    `return_requests must have no DELETE policy, saw ${returnRequestsDeletePolicyCount}.`,
  );

  function assertReturnRpcContract(fnSignature) {
    const prosecdef = pgScalar(`
      SELECT prosecdef::text
      FROM pg_proc
      WHERE oid = '${fnSignature}'::regprocedure
    `);
    assert(
      prosecdef === "t" || prosecdef === "true",
      `${fnSignature} must be SECURITY DEFINER, saw '${prosecdef}'.`,
    );
    const searchPath = pgScalar(`
      SELECT coalesce(array_to_string(proconfig, ','), '')
      FROM pg_proc
      WHERE oid = '${fnSignature}'::regprocedure
    `);
    assert(
      searchPath.toLowerCase().includes("search_path=public") ||
        searchPath.toLowerCase().includes("search_path = public"),
      `${fnSignature} must pin search_path, saw '${searchPath}'.`,
    );
    const publicExec = pgScalar(`
      SELECT has_function_privilege('public', '${fnSignature}', 'EXECUTE')::text
    `);
    assert(
      publicExec === "f" || publicExec === "false",
      `PUBLIC must not EXECUTE ${fnSignature}, saw '${publicExec}'.`,
    );
    const anonExec = pgScalar(`
      SELECT has_function_privilege('anon', '${fnSignature}', 'EXECUTE')::text
    `);
    assert(
      anonExec === "f" || anonExec === "false",
      `anon must not EXECUTE ${fnSignature}, saw '${anonExec}'.`,
    );
    const authExec = pgScalar(`
      SELECT has_function_privilege('authenticated', '${fnSignature}', 'EXECUTE')::text
    `);
    assert(
      authExec === "t" || authExec === "true",
      `authenticated must EXECUTE ${fnSignature}, saw '${authExec}'.`,
    );
    const fnName = fnSignature.replace(/^public\./, "").replace(/\(.*$/, "");
    const namedOverloads = Number(
      pgScalar(`
        SELECT count(*)::text
        FROM pg_proc
        WHERE pronamespace = 'public'::regnamespace
          AND proname = '${fnName}'
      `),
    );
    assert(namedOverloads === 1, `${fnName} must have exactly one overload, saw ${namedOverloads}.`);
  }

  assertReturnRpcContract("public.is_order_return_eligible(uuid)");
  assertReturnRpcContract("public.get_own_order_return_window(uuid)");
  assertReturnRpcContract("public.approve_return_request(uuid, text)");
  assertReturnRpcContract("public.reject_return_request(uuid, text)");
  assertReturnRpcContract("public.complete_return_request(uuid, text)");

  // get_own_order_shipment remains the Phase 2 status/courier/awb contract (untouched by 3C.4).
  const ownShipmentCols = pgScalar(`
    SELECT pg_get_function_result(oid)
    FROM pg_proc
    WHERE oid = 'public.get_own_order_shipment(uuid)'::regprocedure
  `);
  assert(
    /status/i.test(ownShipmentCols) && /courier/i.test(ownShipmentCols) && /awb/i.test(ownShipmentCols),
    `get_own_order_shipment result must stay status/courier/awb, saw '${ownShipmentCols}'.`,
  );
  assert(
    !/delivered_at/i.test(ownShipmentCols) && !/updated_at/i.test(ownShipmentCols),
    `get_own_order_shipment must not expose delivery timestamps, saw '${ownShipmentCols}'.`,
  );

  // Enough stock for many paid fixtures (each line is rrQty); restore to startingStock at the end.
  await admin.from("products").update({ stock: Math.max(startingStock, 500) }).eq("id", productId);

  const rrEmail = `rr.${stamp}@earthhitta.test`;
  const { data: rrAuth, error: rrAuthError } = await admin.auth.admin.createUser({
    email: rrEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Return Request Fixture" },
  });
  assert(!rrAuthError && rrAuth?.user, rrAuthError?.message ?? "Could not create return-request fixture buyer.");
  created.push(rrAuth.user.id);
  const rrBuyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const rrSignIn = await rrBuyer.auth.signInWithPassword({ email: rrEmail, password });
  assert(!rrSignIn.error, rrSignIn.error?.message ?? "Return-request fixture buyer could not sign in.");
  const { data: rrCart, error: rrCartError } = await rrBuyer.from("carts").select("id").single();
  assert(!rrCartError && rrCart, "Return-request fixture buyer did not receive a bag.");
  const rrAddress = { ...address, p_full_name: "Return Request Fixture" };
  const rrUserId = rrAuth.user.id;
  const strangerUserId = created[2];
  const rrQty = 7;

  async function placeRrOrder(keySuffix, quantity = rrQty) {
    await admin.from("order_attempts").delete().eq("user_id", rrUserId);
    await rrBuyer.from("cart_items").delete().eq("cart_id", rrCart.id);
    await rrBuyer.from("cart_items").insert({ cart_id: rrCart.id, product_id: productId, quantity });
    const { data: id, error } = await rrBuyer.rpc("place_order", {
      ...rrAddress,
      p_phone: "9000000077",
      p_idempotency_key: `p3-3c4-${keySuffix}-${stamp}`,
    });
    assert(!error && id, error?.message ?? `Could not place return-request fixture ${keySuffix}.`);
    return id;
  }

  async function markPaidDelivered(orderId, updatedAtIso = new Date().toISOString()) {
    await admin.from("orders").update({ payment_status: "paid" }).eq("id", orderId);
    await admin.from("shipments").upsert({
      order_id: orderId,
      provider: "shiprocket",
      status: "delivered",
      awb: null,
      updated_at: updatedAtIso,
    });
  }

  // Owner-only get_own_order_return_window; stranger/anon denied or empty.
  const windowOrderId = await placeRrOrder("window");
  await markPaidDelivered(windowOrderId, new Date().toISOString());
  const { data: ownWindow, error: ownWindowError } = await rrBuyer
    .rpc("get_own_order_return_window", { p_order_id: windowOrderId })
    .maybeSingle();
  assert(!ownWindowError, ownWindowError?.message ?? "Owner get_own_order_return_window failed.");
  assert(ownWindow?.shipment_status === "delivered", `Owner window status should be delivered, saw ${ownWindow?.shipment_status}.`);
  assert(ownWindow?.delivered_at, "Owner window must include delivered_at when delivered.");
  const { data: strangerWindow, error: strangerWindowError } = await stranger
    .rpc("get_own_order_return_window", { p_order_id: windowOrderId })
    .maybeSingle();
  assert(
    !strangerWindowError || strangerWindow == null,
    strangerWindowError?.message ?? "Non-owner get_own_order_return_window should not error loudly.",
  );
  assert(strangerWindow == null, "Non-owner must not receive a return window row.");
  const anonRrClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonWindow = await anonRrClient.rpc("get_own_order_return_window", { p_order_id: windowOrderId });
  assert(anonWindow.error, "Anonymous get_own_order_return_window must be denied.");
  const { data: ownShipmentStill, error: ownShipmentStillError } = await rrBuyer
    .rpc("get_own_order_shipment", { p_order: windowOrderId })
    .maybeSingle();
  assert(!ownShipmentStillError, ownShipmentStillError?.message ?? "Owner get_own_order_shipment failed after 3C.4.");
  assert(ownShipmentStill?.status === "delivered", `get_own_order_shipment status mismatch, saw ${ownShipmentStill?.status}.`);
  assert(ownShipmentStill?.courier !== undefined, "get_own_order_shipment must still return courier.");
  assert(ownShipmentStill?.awb !== undefined, "get_own_order_shipment must still return awb.");
  assert(ownShipmentStill?.delivered_at === undefined, "get_own_order_shipment must not grow a delivered_at column.");

  // Happy-path owner INSERT for paid + delivered (<=7d) + unreturned.
  const eligibleOrderId = await placeRrOrder("eligible");
  await markPaidDelivered(eligibleOrderId);
  const { data: eligibleInsert, error: eligibleInsertError } = await rrBuyer
    .from("return_requests")
    .insert({
      order_id: eligibleOrderId,
      user_id: rrUserId,
      reason: "Arrived damaged",
      status: "open",
      admin_note: null,
      resolved_at: null,
    })
    .select("id, status, order_id, user_id")
    .single();
  assert(!eligibleInsertError && eligibleInsert, eligibleInsertError?.message ?? "Eligible owner insert failed.");
  assert(eligibleInsert.status === "open", `Eligible insert status should be open, saw ${eligibleInsert.status}.`);
  assert(eligibleInsert.order_id === eligibleOrderId, "Eligible insert order_id mismatch.");
  assert(eligibleInsert.user_id === rrUserId, "Eligible insert user_id mismatch.");

  // Duplicate open/active request on the SAME order denied (partial unique + eligibility).
  const duplicateOpen = await rrBuyer.from("return_requests").insert({
    order_id: eligibleOrderId,
    user_id: rrUserId,
    reason: "Second open attempt",
    status: "open",
    admin_note: null,
    resolved_at: null,
  });
  assert(duplicateOpen.error, "Duplicate open return request on the same order must be denied.");

  // Unpaid order denied.
  const unpaidRrId = await placeRrOrder("unpaid");
  await admin.from("shipments").upsert({
    order_id: unpaidRrId,
    provider: "shiprocket",
    status: "delivered",
    awb: null,
    updated_at: new Date().toISOString(),
  });
  const unpaidInsert = await rrBuyer.from("return_requests").insert({
    order_id: unpaidRrId,
    user_id: rrUserId,
    reason: "Unpaid attempt",
    status: "open",
    admin_note: null,
    resolved_at: null,
  });
  assert(unpaidInsert.error, "Unpaid order return insert must be denied.");
  await rrBuyer.rpc("cancel_order", { p_order: unpaidRrId });

  // Undelivered order denied.
  const undeliveredRrId = await placeRrOrder("undelivered");
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", undeliveredRrId);
  await admin.from("shipments").upsert({
    order_id: undeliveredRrId,
    provider: "shiprocket",
    status: "in_transit",
    awb: "AWB-RR-1",
    updated_at: new Date().toISOString(),
  });
  const undeliveredInsert = await rrBuyer.from("return_requests").insert({
    order_id: undeliveredRrId,
    user_id: rrUserId,
    reason: "Undelivered attempt",
    status: "open",
    admin_note: null,
    resolved_at: null,
  });
  assert(undeliveredInsert.error, "Undelivered order return insert must be denied.");

  // Delivered >7d ago denied.
  const staleRrId = await placeRrOrder("stale");
  const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  await markPaidDelivered(staleRrId, eightDaysAgo);
  const staleInsert = await rrBuyer.from("return_requests").insert({
    order_id: staleRrId,
    user_id: rrUserId,
    reason: "Stale window attempt",
    status: "open",
    admin_note: null,
    resolved_at: null,
  });
  assert(staleInsert.error, "Delivered >7d ago return insert must be denied.");

  // Already returned order denied.
  const alreadyReturnedId = await placeRrOrder("already-returned");
  await markPaidDelivered(alreadyReturnedId);
  const { error: markAlreadyReturnedError } = await other.rpc("mark_order_returned", {
    p_order: alreadyReturnedId,
  });
  assert(!markAlreadyReturnedError, markAlreadyReturnedError?.message ?? "Could not mark fixture already returned.");
  const alreadyReturnedInsert = await rrBuyer.from("return_requests").insert({
    order_id: alreadyReturnedId,
    user_id: rrUserId,
    reason: "Already returned attempt",
    status: "open",
    admin_note: null,
    resolved_at: null,
  });
  assert(alreadyReturnedInsert.error, "Already-returned order return insert must be denied.");

  // Another user's order denied.
  const foreignOrderInsert = await stranger.from("return_requests").insert({
    order_id: eligibleOrderId,
    user_id: strangerUserId,
    reason: "Foreign hijack",
    status: "open",
    admin_note: null,
    resolved_at: null,
  });
  assert(foreignOrderInsert.error, "Another user can insert a return request on someone else's order.");
  const foreignAsOwner = await stranger.from("return_requests").insert({
    order_id: eligibleOrderId,
    user_id: rrUserId,
    reason: "Foreign as owner user_id",
    status: "open",
    admin_note: null,
    resolved_at: null,
  });
  assert(foreignAsOwner.error, "Another user can insert with the owner's user_id.");

  // Owner SELECT; stranger + anon denied. Customer UPDATE/DELETE denied.
  const { data: ownerSeesRr, error: ownerSeesRrError } = await rrBuyer
    .from("return_requests")
    .select("id, status")
    .eq("id", eligibleInsert.id)
    .maybeSingle();
  assert(!ownerSeesRrError && ownerSeesRr?.id === eligibleInsert.id, ownerSeesRrError?.message ?? "Owner SELECT failed.");
  const { data: strangerSeesRr } = await stranger
    .from("return_requests")
    .select("id")
    .eq("id", eligibleInsert.id);
  assert((strangerSeesRr ?? []).length === 0, "Another authenticated customer can SELECT owner return_requests.");
  const anonRrSelect = await anonRrClient.from("return_requests").select("id").limit(5);
  assert(
    anonRrSelect.error || (anonRrSelect.data ?? []).length === 0,
    "Anonymous visitors can SELECT return_requests.",
  );
  const ownerUpdate = await rrBuyer
    .from("return_requests")
    .update({ reason: "Hacked reason" })
    .eq("id", eligibleInsert.id)
    .select("id");
  assert(
    ownerUpdate.error || (ownerUpdate.data ?? []).length === 0,
    "Customer UPDATE on return_requests must be denied.",
  );
  const { data: reasonAfterUpdate } = await admin
    .from("return_requests")
    .select("reason")
    .eq("id", eligibleInsert.id)
    .single();
  assert(reasonAfterUpdate?.reason === "Arrived damaged", "Customer UPDATE must not change reason.");
  const ownerDelete = await rrBuyer.from("return_requests").delete().eq("id", eligibleInsert.id).select("id");
  assert(
    ownerDelete.error || (ownerDelete.data ?? []).length === 0,
    "Customer DELETE on return_requests must be denied.",
  );
  const { data: rrStillThere } = await admin
    .from("return_requests")
    .select("id")
    .eq("id", eligibleInsert.id)
    .maybeSingle();
  assert(rrStillThere?.id === eligibleInsert.id, "Customer DELETE must leave the row.");

  // Non-admin denied on admin RPCs.
  const customerApprove = await rrBuyer.rpc("approve_return_request", {
    p_request_id: eligibleInsert.id,
    p_admin_note: null,
  });
  assert(customerApprove.error, "Customer must not approve_return_request.");
  const customerReject = await rrBuyer.rpc("reject_return_request", {
    p_request_id: eligibleInsert.id,
    p_admin_note: null,
  });
  assert(customerReject.error, "Customer must not reject_return_request.");
  const customerComplete = await rrBuyer.rpc("complete_return_request", {
    p_request_id: eligibleInsert.id,
    p_admin_note: null,
  });
  assert(customerComplete.error, "Customer must not complete_return_request.");

  // Admin reject: marks rejected, no stock restore, no returned_at.
  const rejectOrderId = await placeRrOrder("reject");
  await markPaidDelivered(rejectOrderId);
  const { data: rejectReq, error: rejectReqError } = await rrBuyer
    .from("return_requests")
    .insert({
      order_id: rejectOrderId,
      user_id: rrUserId,
      reason: "Changed mind",
      status: "open",
      admin_note: null,
      resolved_at: null,
    })
    .select("id")
    .single();
  assert(!rejectReqError && rejectReq, rejectReqError?.message ?? "Could not create reject fixture request.");
  const { data: stockBeforeReject } = await admin.from("products").select("stock").eq("id", productId).single();
  const rejectResult = await other.rpc("reject_return_request", {
    p_request_id: rejectReq.id,
    p_admin_note: "Not eligible",
  });
  assert(!rejectResult.error, rejectResult.error?.message ?? "Admin reject_return_request failed.");
  assert(rejectResult.data?.ok === true, `reject should ok=true, saw ${JSON.stringify(rejectResult.data)}`);
  assert(rejectResult.data?.status === "rejected", `reject status should be rejected, saw ${JSON.stringify(rejectResult.data)}`);
  const { data: rejectedRow } = await admin
    .from("return_requests")
    .select("status, resolved_at, admin_note")
    .eq("id", rejectReq.id)
    .single();
  assert(rejectedRow?.status === "rejected", `Row status should be rejected, saw ${rejectedRow?.status}.`);
  assert(rejectedRow?.resolved_at, "Reject must set resolved_at.");
  assert(rejectedRow?.admin_note === "Not eligible", `Reject admin_note mismatch, saw ${rejectedRow?.admin_note}.`);
  const { data: stockAfterReject } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterReject.stock === stockBeforeReject.stock,
    "Reject must not restore stock.",
  );
  const { data: rejectOrderRow } = await admin
    .from("orders")
    .select("returned_at")
    .eq("id", rejectOrderId)
    .single();
  assert(rejectOrderRow?.returned_at == null, "Reject must leave orders.returned_at null.");

  // Sibling isolation: after approved/completed on Order A, same customer can still insert on Order B.
  const siblingAId = await placeRrOrder("sibling-a");
  await markPaidDelivered(siblingAId);
  const { data: siblingAReq, error: siblingAReqError } = await rrBuyer
    .from("return_requests")
    .insert({
      order_id: siblingAId,
      user_id: rrUserId,
      reason: "Sibling A",
      status: "open",
      admin_note: null,
      resolved_at: null,
    })
    .select("id")
    .single();
  assert(!siblingAReqError && siblingAReq, siblingAReqError?.message ?? "Could not create sibling A request.");
  const approveSibling = await other.rpc("approve_return_request", {
    p_request_id: siblingAReq.id,
    p_admin_note: null,
  });
  assert(!approveSibling.error, approveSibling.error?.message ?? "Could not approve sibling A.");
  const siblingBId = await placeRrOrder("sibling-b");
  await markPaidDelivered(siblingBId);
  const { data: siblingBReq, error: siblingBReqError } = await rrBuyer
    .from("return_requests")
    .insert({
      order_id: siblingBId,
      user_id: rrUserId,
      reason: "Sibling B after A approved",
      status: "open",
      admin_note: null,
      resolved_at: null,
    })
    .select("id, order_id, status")
    .single();
  assert(
    !siblingBReqError && siblingBReq,
    siblingBReqError?.message ?? "Customer must still insert on eligible Order B after Order A is approved.",
  );
  assert(siblingBReq.order_id === siblingBId, "Sibling B insert order_id mismatch.");

  // Complete sibling A: mark_order_returned once; stock restore once; revenue exclusion; second complete no double restore.
  const { data: stockBeforeComplete } = await admin.from("products").select("stock").eq("id", productId).single();
  const { data: revenueBefore } = await admin
    .from("orders")
    .select("id, total_cents, payment_status, status, returned_at")
    .eq("id", siblingAId)
    .single();
  assert(revenueBefore?.payment_status === "paid", "Sibling A must be paid before complete.");
  assert(revenueBefore?.returned_at == null, "Sibling A returned_at must be null before complete.");
  const unitsBeforeComplete = await other.rpc("product_units_sold");
  assert(!unitsBeforeComplete.error, unitsBeforeComplete.error?.message ?? "product_units_sold failed before complete.");
  const rrTeaUnits = (rows) => {
    const row = (rows ?? []).find((entry) => entry.product_id === productId);
    return Number(row?.units ?? 0);
  };
  const unitsBaselineComplete = rrTeaUnits(unitsBeforeComplete.data);

  const completeFirst = await other.rpc("complete_return_request", {
    p_request_id: siblingAReq.id,
    p_admin_note: "Restocked",
  });
  assert(!completeFirst.error, completeFirst.error?.message ?? "Admin complete_return_request failed.");
  assert(completeFirst.data?.ok === true, `complete should ok=true, saw ${JSON.stringify(completeFirst.data)}`);
  assert(completeFirst.data?.already === false, `first complete already should be false, saw ${JSON.stringify(completeFirst.data)}`);
  assert(completeFirst.data?.status === "completed", `complete status should be completed, saw ${JSON.stringify(completeFirst.data)}`);
  assert(completeFirst.data?.order_id === siblingAId, "complete must return order_id.");
  assert(
    completeFirst.data?.mark_order_returned?.ok === true,
    `complete must call mark_order_returned once, saw ${JSON.stringify(completeFirst.data?.mark_order_returned)}`,
  );

  const { data: stockAfterComplete } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterComplete.stock === stockBeforeComplete.stock + rrQty,
    `Complete should restore ${rrQty} units once, was ${stockBeforeComplete.stock}, now ${stockAfterComplete.stock}.`,
  );
  const { data: completedOrder } = await admin
    .from("orders")
    .select("returned_at, payment_status")
    .eq("id", siblingAId)
    .single();
  assert(completedOrder?.returned_at != null, "Complete must set orders.returned_at.");
  assert(completedOrder?.payment_status === "paid", "Complete must leave payment_status paid.");
  const { data: completedReq } = await admin
    .from("return_requests")
    .select("status, resolved_at")
    .eq("id", siblingAReq.id)
    .single();
  assert(completedReq?.status === "completed", `Request should be completed, saw ${completedReq?.status}.`);
  assert(completedReq?.resolved_at, "Complete must set resolved_at.");

  const unitsAfterComplete = await other.rpc("product_units_sold");
  assert(!unitsAfterComplete.error, unitsAfterComplete.error?.message ?? "product_units_sold failed after complete.");
  assert(
    rrTeaUnits(unitsAfterComplete.data) === unitsBaselineComplete - rrQty,
    `Returned order must drop out of product_units_sold (before ${unitsBaselineComplete}, after ${rrTeaUnits(unitsAfterComplete.data)}).`,
  );

  const completeSecond = await other.rpc("complete_return_request", {
    p_request_id: siblingAReq.id,
    p_admin_note: null,
  });
  assert(!completeSecond.error, completeSecond.error?.message ?? "Second complete_return_request failed.");
  assert(
    completeSecond.data?.already === true,
    `Second complete should already=true (no double mark_order_returned), saw ${JSON.stringify(completeSecond.data)}`,
  );
  const { data: stockAfterSecondComplete } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(
    stockAfterSecondComplete.stock === stockAfterComplete.stock,
    `Second complete must not double-restore stock (was ${stockAfterComplete.stock}, now ${stockAfterSecondComplete.stock}).`,
  );

  // After completed on A, sibling B insert already succeeded above; also verify completed sibling still allows a fresh Order C.
  const siblingCId = await placeRrOrder("sibling-c");
  await markPaidDelivered(siblingCId);
  const { data: siblingCReq, error: siblingCReqError } = await rrBuyer
    .from("return_requests")
    .insert({
      order_id: siblingCId,
      user_id: rrUserId,
      reason: "Sibling C after A completed",
      status: "open",
      admin_note: null,
      resolved_at: null,
    })
    .select("id, order_id")
    .single();
  assert(
    !siblingCReqError && siblingCReq,
    siblingCReqError?.message ?? "Customer must still insert on eligible Order C after Order A is completed.",
  );
  assert(siblingCReq.order_id === siblingCId, "Sibling C insert order_id mismatch.");

  // Blocking active request on same order: approved sibling B cannot get a second open insert.
  const approveSiblingB = await other.rpc("approve_return_request", {
    p_request_id: siblingBReq.id,
    p_admin_note: null,
  });
  assert(!approveSiblingB.error, approveSiblingB.error?.message ?? "Could not approve sibling B.");
  const secondOnApproved = await rrBuyer.from("return_requests").insert({
    order_id: siblingBId,
    user_id: rrUserId,
    reason: "Second on approved B",
    status: "open",
    admin_note: null,
    resolved_at: null,
  });
  assert(secondOnApproved.error, "Active approved request must block a new open insert on the same order.");

  await admin.from("return_requests").delete().eq("user_id", rrUserId);
  await admin.from("orders").delete().eq("user_id", rrUserId);
  await rrBuyer.from("cart_items").delete().eq("cart_id", rrCart.id);
  await admin.from("products").update({ stock: startingStock }).eq("id", productId);

  // Phase 3 PR 3D.4: newsletter_subscribers unsubscribed_at + select/update RLS stay admin/service-only.
  const newsletterCol = pgScalar(`
    SELECT is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'newsletter_subscribers'
      AND column_name = 'unsubscribed_at'
  `);
  assert(
    newsletterCol === "YES",
    `newsletter_subscribers.unsubscribed_at must exist and be nullable, saw '${newsletterCol}'.`,
  );
  const newsletterRls = pgScalar(`
    SELECT relrowsecurity::text
    FROM pg_class
    WHERE oid = 'public.newsletter_subscribers'::regclass
  `);
  assert(
    newsletterRls === "t" || newsletterRls === "true",
    `newsletter_subscribers must enable RLS, saw '${newsletterRls}'.`,
  );
  const newsletterUpdatePolicies = pgScalar(`
    SELECT count(*)::text
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'newsletter_subscribers'
      AND cmd = 'UPDATE'
  `);
  assert(
    newsletterUpdatePolicies === "0",
    `newsletter_subscribers must have no UPDATE policies, saw ${newsletterUpdatePolicies}.`,
  );

  const newsletterFresh = `nl.fresh.${stamp}@earthhitta.test`;
  const newsletterDup = `nl.dup.${stamp}@earthhitta.test`;
  const newsletterAnonClient = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Plain insert (no RETURNING): anon has insert RLS but no select policy.
  const { error: newsletterInsertError } = await newsletterAnonClient
    .from("newsletter_subscribers")
    .insert({ email: newsletterFresh });
  assert(!newsletterInsertError, newsletterInsertError?.message ?? "Anon insert of a fresh newsletter email should succeed.");
  const { data: newsletterInserted, error: newsletterReadError } = await admin
    .from("newsletter_subscribers")
    .select("email, unsubscribed_at")
    .eq("email", newsletterFresh)
    .single();
  assert(
    !newsletterReadError && newsletterInserted,
    newsletterReadError?.message ?? "Service-role could not read back the fresh newsletter insert.",
  );
  assert(newsletterInserted.email === newsletterFresh, "Inserted newsletter email mismatch.");
  assert(
    newsletterInserted.unsubscribed_at == null,
    "Fresh newsletter subscriber must start with null unsubscribed_at.",
  );

  const { error: newsletterDupInsertError } = await newsletterAnonClient
    .from("newsletter_subscribers")
    .insert({ email: newsletterDup });
  assert(
    !newsletterDupInsertError,
    newsletterDupInsertError?.message ?? "First insert of duplicate-probe email should succeed.",
  );
  const newsletterDupAgain = await newsletterAnonClient
    .from("newsletter_subscribers")
    .insert({ email: newsletterDup });
  assert(newsletterDupAgain.error, "Duplicate newsletter insert must be rejected.");
  assert(
    newsletterDupAgain.error.code === "23505" || /duplicate|unique/i.test(String(newsletterDupAgain.error.message)),
    `Duplicate newsletter insert should hit unique constraint, got: ${newsletterDupAgain.error.message}`,
  );

  const { data: anonNewsletterSelect, error: anonNewsletterSelectError } = await newsletterAnonClient
    .from("newsletter_subscribers")
    .select("email, unsubscribed_at")
    .eq("email", newsletterFresh);
  assert(
    anonNewsletterSelectError || (anonNewsletterSelect ?? []).length === 0,
    "Anonymous visitors can SELECT newsletter_subscribers.",
  );

  const { data: buyerNewsletterSelect, error: buyerNewsletterSelectError } = await buyer
    .from("newsletter_subscribers")
    .select("email, unsubscribed_at")
    .eq("email", newsletterFresh);
  assert(
    buyerNewsletterSelectError || (buyerNewsletterSelect ?? []).length === 0,
    "Authenticated non-admin customers can SELECT newsletter_subscribers.",
  );

  const anonNewsletterUpdate = await newsletterAnonClient
    .from("newsletter_subscribers")
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq("email", newsletterFresh)
    .select("email");
  assert(
    anonNewsletterUpdate.error || (anonNewsletterUpdate.data ?? []).length === 0,
    "Anonymous visitors can UPDATE newsletter_subscribers.unsubscribed_at.",
  );

  const buyerNewsletterUpdate = await buyer
    .from("newsletter_subscribers")
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq("email", newsletterFresh)
    .select("email");
  assert(
    buyerNewsletterUpdate.error || (buyerNewsletterUpdate.data ?? []).length === 0,
    "Authenticated non-admin customers can UPDATE newsletter_subscribers.",
  );

  const { data: afterDeniedUpdates, error: afterDeniedUpdatesError } = await admin
    .from("newsletter_subscribers")
    .select("email, unsubscribed_at")
    .eq("email", newsletterFresh)
    .single();
  assert(!afterDeniedUpdatesError && afterDeniedUpdates, afterDeniedUpdatesError?.message ?? "Could not re-read newsletter fixture.");
  assert(
    afterDeniedUpdates.unsubscribed_at == null,
    "Denied UPDATE paths must leave unsubscribed_at null.",
  );

  const unsubscribeAt = new Date(Date.now() - 5_000).toISOString();
  const { data: serviceUnsubscribed, error: serviceUnsubscribeError } = await admin
    .from("newsletter_subscribers")
    .update({ unsubscribed_at: unsubscribeAt })
    .eq("email", newsletterFresh)
    .select("email, unsubscribed_at")
    .single();
  assert(
    !serviceUnsubscribeError && serviceUnsubscribed,
    serviceUnsubscribeError?.message ?? "Service-role update of unsubscribed_at failed.",
  );
  assert(
    serviceUnsubscribed.unsubscribed_at != null,
    "Service-role unsubscribe must persist a non-null unsubscribed_at.",
  );
  assert(
    new Date(serviceUnsubscribed.unsubscribed_at).getTime() === new Date(unsubscribeAt).getTime(),
    `Service-role unsubscribed_at mismatch, saw ${serviceUnsubscribed.unsubscribed_at}.`,
  );

  // Phase 3 PR 3D.5: inquiries + inquiry_attempts — submit_inquiry rate limit, strict RLS, admin resolve/reopen.
  const inquiriesTableExists = pgScalar(`
    SELECT to_regclass('public.inquiries') IS NOT NULL
  `);
  assert(
    inquiriesTableExists === "t" || inquiriesTableExists === "true",
    "inquiries table must exist.",
  );
  const inquiryAttemptsTableExists = pgScalar(`
    SELECT to_regclass('public.inquiry_attempts') IS NOT NULL
  `);
  assert(
    inquiryAttemptsTableExists === "t" || inquiryAttemptsTableExists === "true",
    "inquiry_attempts table must exist.",
  );
  const inquiriesRls = pgScalar(`
    SELECT relrowsecurity::text
    FROM pg_class
    WHERE oid = 'public.inquiries'::regclass
  `);
  assert(
    inquiriesRls === "t" || inquiriesRls === "true",
    `inquiries must enable RLS, saw '${inquiriesRls}'.`,
  );
  const inquiryAttemptsRls = pgScalar(`
    SELECT relrowsecurity::text
    FROM pg_class
    WHERE oid = 'public.inquiry_attempts'::regclass
  `);
  assert(
    inquiryAttemptsRls === "t" || inquiryAttemptsRls === "true",
    `inquiry_attempts must enable RLS, saw '${inquiryAttemptsRls}'.`,
  );

  const submitInquiryFn = "public.submit_inquiry(text, text, text, text, text)";
  const checkInquiryRateLimitFn = "public.check_inquiry_rate_limit(text)";
  const inquiryClientIpFn = "public.inquiry_client_ip_from_headers()";

  assert(
    pgScalar(`
      SELECT COUNT(*)::text
      FROM pg_proc
      WHERE proname = 'submit_inquiry'
        AND pronamespace = 'public'::regnamespace
    `) === "1",
    "Expected exactly one public.submit_inquiry overload.",
  );
  assert(
    pgScalar(`
      SELECT COUNT(*)::text
      FROM pg_proc
      WHERE proname = 'check_inquiry_rate_limit'
        AND pronamespace = 'public'::regnamespace
    `) === "1",
    "Expected exactly one public.check_inquiry_rate_limit overload.",
  );
  assert(
    pgScalar(`
      SELECT COUNT(*)::text
      FROM pg_proc
      WHERE proname = 'inquiry_client_ip_from_headers'
        AND pronamespace = 'public'::regnamespace
    `) === "1",
    "Expected exactly one public.inquiry_client_ip_from_headers overload.",
  );

  function assertInquiryRpcContract(label, fnSignature, { anonMayExecute, authMayExecute }) {
    const prosecdef = pgScalar(`
      SELECT prosecdef::text
      FROM pg_proc
      WHERE oid = '${fnSignature}'::regprocedure
    `);
    assert(
      prosecdef === "t" || prosecdef === "true",
      `${label} must be SECURITY DEFINER, saw '${prosecdef}'.`,
    );
    const searchPath = pgScalar(`
      SELECT coalesce(array_to_string(proconfig, ','), '')
      FROM pg_proc
      WHERE oid = '${fnSignature}'::regprocedure
    `);
    assert(
      searchPath.toLowerCase().includes("search_path=public") ||
        searchPath.toLowerCase().includes("search_path = public"),
      `${label} must pin search_path, saw '${searchPath}'.`,
    );
    const publicExec = pgScalar(`
      SELECT has_function_privilege('public', '${fnSignature}', 'EXECUTE')::text
    `);
    assert(
      publicExec === "f" || publicExec === "false",
      `PUBLIC must not EXECUTE ${label}, saw '${publicExec}'.`,
    );
    const anonExec = pgScalar(`
      SELECT has_function_privilege('anon', '${fnSignature}', 'EXECUTE')::text
    `);
    if (anonMayExecute) {
      assert(
        anonExec === "t" || anonExec === "true",
        `anon must EXECUTE ${label}, saw '${anonExec}'.`,
      );
    } else {
      assert(
        anonExec === "f" || anonExec === "false",
        `anon must not EXECUTE ${label}, saw '${anonExec}'.`,
      );
    }
    const authExec = pgScalar(`
      SELECT has_function_privilege('authenticated', '${fnSignature}', 'EXECUTE')::text
    `);
    if (authMayExecute) {
      assert(
        authExec === "t" || authExec === "true",
        `authenticated must EXECUTE ${label}, saw '${authExec}'.`,
      );
    } else {
      assert(
        authExec === "f" || authExec === "false",
        `authenticated must not EXECUTE ${label}, saw '${authExec}'.`,
      );
    }
  }

  assertInquiryRpcContract("submit_inquiry", submitInquiryFn, {
    anonMayExecute: true,
    authMayExecute: true,
  });
  assertInquiryRpcContract("check_inquiry_rate_limit", checkInquiryRateLimitFn, {
    anonMayExecute: false,
    authMayExecute: false,
  });
  assertInquiryRpcContract("inquiry_client_ip_from_headers", inquiryClientIpFn, {
    anonMayExecute: false,
    authMayExecute: false,
  });

  for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
    const anonPriv = pgScalar(`
      SELECT has_table_privilege('anon', 'public.inquiries', '${privilege}')::text
    `);
    assert(
      anonPriv === "f" || anonPriv === "false",
      `anon must not ${privilege} inquiries, saw '${anonPriv}'.`,
    );
    const anonAttemptsPriv = pgScalar(`
      SELECT has_table_privilege('anon', 'public.inquiry_attempts', '${privilege}')::text
    `);
    assert(
      anonAttemptsPriv === "f" || anonAttemptsPriv === "false",
      `anon must not ${privilege} inquiry_attempts, saw '${anonAttemptsPriv}'.`,
    );
  }
  for (const privilege of ["INSERT", "DELETE"]) {
    const authPriv = pgScalar(`
      SELECT has_table_privilege('authenticated', 'public.inquiries', '${privilege}')::text
    `);
    assert(
      authPriv === "f" || authPriv === "false",
      `authenticated must not ${privilege} inquiries, saw '${authPriv}'.`,
    );
  }
  for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
    const authAttemptsPriv = pgScalar(`
      SELECT has_table_privilege('authenticated', 'public.inquiry_attempts', '${privilege}')::text
    `);
    assert(
      authAttemptsPriv === "f" || authAttemptsPriv === "false",
      `authenticated must not ${privilege} inquiry_attempts, saw '${authAttemptsPriv}'.`,
    );
  }
  const authSelectInquiries = pgScalar(`
    SELECT has_table_privilege('authenticated', 'public.inquiries', 'SELECT')::text
  `);
  assert(
    authSelectInquiries === "t" || authSelectInquiries === "true",
    `authenticated must SELECT inquiries (admin RLS), saw '${authSelectInquiries}'.`,
  );
  const authUpdateInquiries = pgScalar(`
    SELECT has_table_privilege('authenticated', 'public.inquiries', 'UPDATE')::text
  `);
  assert(
    authUpdateInquiries === "t" || authUpdateInquiries === "true",
    `authenticated must UPDATE inquiries (admin RLS), saw '${authUpdateInquiries}'.`,
  );

  const inquiryAnonClient = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const inquiryEmailA = `inq.a.${stamp}@earthhitta.test`;
  const inquiryEmailB = `inq.b.${stamp}@earthhitta.test`;
  const inquiryEmailRate = `inq.rate.${stamp}@earthhitta.test`;
  const inquiryCallerRateKey = `caller-supplied-${stamp}`;
  const inquiryEmailRateKey = `email:${inquiryEmailRate}`;

  async function resetInquiryAttempts() {
    // SQL derives ip:/email: keys and ignores p_rate_key; wipe the ledger for this isolated table.
    const { error } = await admin.from("inquiry_attempts").delete().not("id", "is", null);
    assert(!error, error?.message ?? "Could not reset inquiry_attempts.");
  }

  await resetInquiryAttempts();
  await admin.from("inquiries").delete().like("email", `inq.%.${stamp}@earthhitta.test`);

  const inquiryPayload = {
    p_name: "Inquiry Fixture",
    p_email: inquiryEmailA,
    p_order_number: null,
    p_message: "Please advise on the Kumkumadi ritual oil shelf life.",
    p_rate_key: inquiryCallerRateKey,
  };

  const { data: anonInquiryId, error: anonInquiryError } = await inquiryAnonClient.rpc(
    "submit_inquiry",
    inquiryPayload,
  );
  assert(!anonInquiryError && anonInquiryId, anonInquiryError?.message ?? "Anon submit_inquiry failed.");

  const { data: anonInquiryRow, error: anonInquiryReadError } = await admin
    .from("inquiries")
    .select("id, name, email, order_number, message, status, resolved_at")
    .eq("id", anonInquiryId)
    .single();
  assert(
    !anonInquiryReadError && anonInquiryRow,
    anonInquiryReadError?.message ?? "Service-role could not read back anon inquiry.",
  );
  assert(anonInquiryRow.email === inquiryEmailA, "Anon inquiry email mismatch.");
  assert(anonInquiryRow.status === "open", `Anon inquiry should start open, saw '${anonInquiryRow.status}'.`);
  assert(anonInquiryRow.resolved_at == null, "Open inquiry must have null resolved_at.");
  assert(anonInquiryRow.order_number == null, "Null order_number should persist as null.");

  const { data: authInquiryId, error: authInquiryError } = await buyer.rpc("submit_inquiry", {
    ...inquiryPayload,
    p_email: inquiryEmailB,
    p_order_number: "ORD-3D5",
    p_rate_key: `rotated-${inquiryCallerRateKey}`,
  });
  assert(
    !authInquiryError && authInquiryId,
    authInquiryError?.message ?? "Authenticated non-admin submit_inquiry failed.",
  );
  const { data: authInquiryRow, error: authInquiryReadError } = await admin
    .from("inquiries")
    .select("id, email, order_number, status")
    .eq("id", authInquiryId)
    .single();
  assert(
    !authInquiryReadError && authInquiryRow,
    authInquiryReadError?.message ?? "Service-role could not read back authenticated inquiry.",
  );
  assert(authInquiryRow.email === inquiryEmailB, "Authenticated inquiry email mismatch.");
  assert(authInquiryRow.order_number === "ORD-3D5", "Authenticated inquiry order_number mismatch.");
  assert(authInquiryRow.status === "open", "Authenticated inquiry should start open.");

  // Rate limit: 5 / 10 min. SQL ignores p_rate_key and derives ip:/email: keys.
  // Reset the ledger so earlier loopback anon/non-admin calls do not pre-consume attempts.
  await resetInquiryAttempts();
  for (let i = 0; i < 5; i += 1) {
    const { data: rateOkId, error: rateOkError } = await inquiryAnonClient.rpc("submit_inquiry", {
      ...inquiryPayload,
      p_email: inquiryEmailRate,
      p_name: `Rate Ok ${i + 1}`,
      p_message: `Rate-limit success probe message number ${i + 1}.`,
      p_rate_key: `rotated-success-${i}-${stamp}`,
    });
    assert(
      !rateOkError && rateOkId,
      rateOkError?.message ?? `Rate-limit attempt ${i + 1}/5 should succeed.`,
    );
  }
  const { error: rateBlockedError } = await inquiryAnonClient.rpc("submit_inquiry", {
    ...inquiryPayload,
    p_email: inquiryEmailRate,
    p_name: "Rate Blocked",
    p_message: "This sixth inquiry on the same derived rate key must fail.",
    p_rate_key: `rotated-blocked-${stamp}`,
  });
  assert(rateBlockedError, "6th submit_inquiry should be rate-limited.");
  assert(
    /too many inquiries/i.test(String(rateBlockedError.message)),
    `Rate limit message should mention too many inquiries, got: ${rateBlockedError.message}`,
  );
  const { error: rotatedKeyBypassError } = await inquiryAnonClient.rpc("submit_inquiry", {
    ...inquiryPayload,
    p_email: inquiryEmailRate,
    p_name: "Rate Bypass",
    p_message: "Rotating p_rate_key must not bypass the sixth-attempt limit.",
    p_rate_key: `completely-different-rate-key-${stamp}`,
  });
  assert(
    rotatedKeyBypassError,
    "Rotating p_rate_key must not bypass the inquiry rate limit.",
  );
  assert(
    /too many inquiries/i.test(String(rotatedKeyBypassError.message)),
    `Rotated p_rate_key bypass should still raise too many inquiries, got: ${rotatedKeyBypassError.message}`,
  );

  const anonSelectInquiries = await inquiryAnonClient
    .from("inquiries")
    .select("id, email")
    .eq("email", inquiryEmailA);
  assert(
    anonSelectInquiries.error || (anonSelectInquiries.data ?? []).length === 0,
    "Anonymous visitors can SELECT inquiries.",
  );
  const buyerSelectInquiries = await buyer
    .from("inquiries")
    .select("id, email")
    .eq("email", inquiryEmailA);
  assert(
    buyerSelectInquiries.error || (buyerSelectInquiries.data ?? []).length === 0,
    "Authenticated non-admin customers can SELECT inquiries.",
  );

  const anonInsertInquiry = await inquiryAnonClient.from("inquiries").insert({
    name: "Direct Insert",
    email: `inq.direct.${stamp}@earthhitta.test`,
    message: "Direct insert must be denied under RLS and grants.",
  });
  assert(anonInsertInquiry.error, "Anonymous direct INSERT on inquiries must fail.");
  const buyerInsertInquiry = await buyer.from("inquiries").insert({
    name: "Direct Insert",
    email: `inq.direct.${stamp}@earthhitta.test`,
    message: "Direct insert must be denied under RLS and grants.",
  });
  assert(buyerInsertInquiry.error, "Authenticated non-admin direct INSERT on inquiries must fail.");

  const anonUpdateInquiry = await inquiryAnonClient
    .from("inquiries")
    .update({ status: "resolved", resolved_at: new Date().toISOString() })
    .eq("id", anonInquiryId)
    .select("id");
  assert(
    anonUpdateInquiry.error || (anonUpdateInquiry.data ?? []).length === 0,
    "Anonymous visitors can UPDATE inquiries.",
  );
  const buyerUpdateInquiry = await buyer
    .from("inquiries")
    .update({ status: "resolved", resolved_at: new Date().toISOString() })
    .eq("id", anonInquiryId)
    .select("id");
  assert(
    buyerUpdateInquiry.error || (buyerUpdateInquiry.data ?? []).length === 0,
    "Authenticated non-admin customers can UPDATE inquiries.",
  );

  const anonDeleteInquiry = await inquiryAnonClient.from("inquiries").delete().eq("id", anonInquiryId).select("id");
  assert(
    anonDeleteInquiry.error || (anonDeleteInquiry.data ?? []).length === 0,
    "Anonymous visitors can DELETE inquiries.",
  );
  const buyerDeleteInquiry = await buyer.from("inquiries").delete().eq("id", anonInquiryId).select("id");
  assert(
    buyerDeleteInquiry.error || (buyerDeleteInquiry.data ?? []).length === 0,
    "Authenticated non-admin customers can DELETE inquiries.",
  );

  const anonSelectAttempts = await inquiryAnonClient
    .from("inquiry_attempts")
    .select("id, rate_key")
    .eq("rate_key", inquiryEmailRateKey);
  assert(
    anonSelectAttempts.error || (anonSelectAttempts.data ?? []).length === 0,
    "Anonymous visitors can SELECT inquiry_attempts.",
  );
  const buyerSelectAttempts = await buyer
    .from("inquiry_attempts")
    .select("id, rate_key")
    .eq("rate_key", inquiryEmailRateKey);
  assert(
    buyerSelectAttempts.error || (buyerSelectAttempts.data ?? []).length === 0,
    "Authenticated non-admin customers can SELECT inquiry_attempts.",
  );
  const anonInsertAttempt = await inquiryAnonClient.from("inquiry_attempts").insert({
    rate_key: `probe.${stamp}`,
  });
  assert(anonInsertAttempt.error, "Anonymous direct INSERT on inquiry_attempts must fail.");
  const buyerInsertAttempt = await buyer.from("inquiry_attempts").insert({
    rate_key: `probe.${stamp}`,
  });
  assert(buyerInsertAttempt.error, "Authenticated non-admin direct INSERT on inquiry_attempts must fail.");
  const anonUpdateAttempt = await inquiryAnonClient
    .from("inquiry_attempts")
    .update({ rate_key: `hacked.${stamp}` })
    .eq("rate_key", inquiryEmailRateKey)
    .select("id");
  assert(
    anonUpdateAttempt.error || (anonUpdateAttempt.data ?? []).length === 0,
    "Anonymous visitors can UPDATE inquiry_attempts.",
  );
  const buyerUpdateAttempt = await buyer
    .from("inquiry_attempts")
    .update({ rate_key: `hacked.${stamp}` })
    .eq("rate_key", inquiryEmailRateKey)
    .select("id");
  assert(
    buyerUpdateAttempt.error || (buyerUpdateAttempt.data ?? []).length === 0,
    "Authenticated non-admin customers can UPDATE inquiry_attempts.",
  );
  const anonDeleteAttempt = await inquiryAnonClient
    .from("inquiry_attempts")
    .delete()
    .eq("rate_key", inquiryEmailRateKey)
    .select("id");
  assert(
    anonDeleteAttempt.error || (anonDeleteAttempt.data ?? []).length === 0,
    "Anonymous visitors can DELETE inquiry_attempts.",
  );
  const buyerDeleteAttempt = await buyer
    .from("inquiry_attempts")
    .delete()
    .eq("rate_key", inquiryEmailRateKey)
    .select("id");
  assert(
    buyerDeleteAttempt.error || (buyerDeleteAttempt.data ?? []).length === 0,
    "Authenticated non-admin customers can DELETE inquiry_attempts.",
  );

  // Admin (other is still promoted) can SELECT and UPDATE resolve/reopen transitions.
  const { data: adminListed, error: adminListError } = await other
    .from("inquiries")
    .select("id, status, resolved_at, email")
    .eq("id", anonInquiryId)
    .single();
  assert(!adminListError && adminListed, adminListError?.message ?? "Admin SELECT of inquiries failed.");
  assert(adminListed.status === "open", "Admin should still see the inquiry as open before resolve.");
  assert(adminListed.resolved_at == null, "Admin-listed open inquiry must have null resolved_at.");

  const resolveAt = new Date(Date.now() - 2_000).toISOString();
  const { data: resolvedRow, error: resolveError } = await other
    .from("inquiries")
    .update({ status: "resolved", resolved_at: resolveAt })
    .eq("id", anonInquiryId)
    .eq("status", "open")
    .select("id, status, resolved_at")
    .single();
  assert(!resolveError && resolvedRow, resolveError?.message ?? "Admin resolve UPDATE failed.");
  assert(resolvedRow.status === "resolved", `Resolved status mismatch, saw '${resolvedRow.status}'.`);
  assert(resolvedRow.resolved_at != null, "Resolved inquiry must set resolved_at.");
  assert(
    new Date(resolvedRow.resolved_at).getTime() === new Date(resolveAt).getTime(),
    `Resolved_at mismatch, saw ${resolvedRow.resolved_at}.`,
  );

  const { data: reopenedRow, error: reopenError } = await other
    .from("inquiries")
    .update({ status: "open", resolved_at: null })
    .eq("id", anonInquiryId)
    .eq("status", "resolved")
    .select("id, status, resolved_at")
    .single();
  assert(!reopenError && reopenedRow, reopenError?.message ?? "Admin reopen UPDATE failed.");
  assert(reopenedRow.status === "open", `Reopened status mismatch, saw '${reopenedRow.status}'.`);
  assert(reopenedRow.resolved_at == null, "Reopened inquiry must clear resolved_at.");

  await admin.from("inquiries").delete().like("email", `inq.%.${stamp}@earthhitta.test`);
  await resetInquiryAttempts();

  // Phase 3 PR 3E.1: stock_ledger — admin-read RLS, append-only trigger, five movers, SECURITY DEFINER.
  const stockLedgerProductId = "b9999999-9999-4999-8999-999999999990";
  const stockLedgerSlug = `stock-ledger-${stamp}`;
  const stockLedgerEmail = `stock.ledger.${stamp}@earthhitta.test`;
  const stockLedgerPassword = "ritual-test-pass";
  const stockLedgerQty = 7;
  const stockLedgerStartStock = 40;

  const { data: ledgerAuth, error: ledgerAuthError } = await admin.auth.admin.createUser({
    email: stockLedgerEmail,
    password: stockLedgerPassword,
    email_confirm: true,
    user_metadata: { full_name: "Stock Ledger Fixture" },
  });
  assert(!ledgerAuthError && ledgerAuth.user, ledgerAuthError?.message ?? "Could not create stock_ledger fixture user.");
  created.push(ledgerAuth.user.id);

  const ledgerBuyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const ledgerSignIn = await ledgerBuyer.auth.signInWithPassword({
    email: stockLedgerEmail,
    password: stockLedgerPassword,
  });
  assert(!ledgerSignIn.error, ledgerSignIn.error?.message ?? "Stock ledger fixture could not sign in.");
  const { data: ledgerCart, error: ledgerCartError } = await ledgerBuyer.from("carts").select("id").single();
  assert(!ledgerCartError && ledgerCart, ledgerCartError?.message ?? "Stock ledger fixture cart missing.");

  const { error: ledgerProductError } = await admin.from("products").insert({
    ...productRow,
    id: stockLedgerProductId,
    name: "Stock Ledger Probe",
    slug: stockLedgerSlug,
    price_cents: 3200,
    stock: stockLedgerStartStock,
    published: true,
  });
  assert(!ledgerProductError, ledgerProductError?.message ?? "Could not insert stock_ledger fixture product.");

  const stockLedgerTableExists = pgScalar(`
    SELECT to_regclass('public.stock_ledger') IS NOT NULL
  `);
  assert(
    stockLedgerTableExists === "t" || stockLedgerTableExists === "true",
    "public.stock_ledger table is missing.",
  );
  const stockLedgerRls = pgScalar(`
    SELECT relrowsecurity::text
    FROM pg_class
    WHERE oid = 'public.stock_ledger'::regclass
  `);
  assert(
    stockLedgerRls === "t" || stockLedgerRls === "true",
    `stock_ledger must enable RLS, saw '${stockLedgerRls}'.`,
  );

  for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
    const anonPriv = pgScalar(`
      SELECT has_table_privilege('anon', 'public.stock_ledger', '${privilege}')::text
    `);
    assert(
      anonPriv === "f" || anonPriv === "false",
      `anon must not ${privilege} stock_ledger, saw '${anonPriv}'.`,
    );
  }
  const authSelectLedger = pgScalar(`
    SELECT has_table_privilege('authenticated', 'public.stock_ledger', 'SELECT')::text
  `);
  assert(
    authSelectLedger === "t" || authSelectLedger === "true",
    `authenticated must SELECT stock_ledger (admin RLS), saw '${authSelectLedger}'.`,
  );
  for (const privilege of ["INSERT", "UPDATE", "DELETE"]) {
    const authPriv = pgScalar(`
      SELECT has_table_privilege('authenticated', 'public.stock_ledger', '${privilege}')::text
    `);
    assert(
      authPriv === "f" || authPriv === "false",
      `authenticated must not ${privilege} stock_ledger, saw '${authPriv}'.`,
    );
  }

  function assertStockLedgerRpcContract(label, fnSignature, { searchPathIncludesPublic, anonMayExecute, authMayExecute, serviceMayExecute }) {
    const prosecdef = pgScalar(`
      SELECT prosecdef::text
      FROM pg_proc
      WHERE oid = '${fnSignature}'::regprocedure
    `);
    assert(
      prosecdef === "t" || prosecdef === "true",
      `${label} must be SECURITY DEFINER, saw '${prosecdef}'.`,
    );
    const searchPath = pgScalar(`
      SELECT coalesce(array_to_string(proconfig, ','), '')
      FROM pg_proc
      WHERE oid = '${fnSignature}'::regprocedure
    `);
    assert(/search_path/i.test(searchPath), `${label} must pin search_path, saw '${searchPath}'.`);
    if (searchPathIncludesPublic) {
      assert(
        searchPath.toLowerCase().includes("search_path=public") ||
          searchPath.toLowerCase().includes("search_path = public"),
        `${label} must pin search_path to public, saw '${searchPath}'.`,
      );
    }
    const publicExec = pgScalar(`
      SELECT has_function_privilege('public', '${fnSignature}', 'EXECUTE')::text
    `);
    assert(
      publicExec === "f" || publicExec === "false",
      `PUBLIC must not EXECUTE ${label}, saw '${publicExec}'.`,
    );
    const anonExec = pgScalar(`
      SELECT has_function_privilege('anon', '${fnSignature}', 'EXECUTE')::text
    `);
    if (anonMayExecute) {
      assert(anonExec === "t" || anonExec === "true", `anon must EXECUTE ${label}, saw '${anonExec}'.`);
    } else {
      assert(anonExec === "f" || anonExec === "false", `anon must not EXECUTE ${label}, saw '${anonExec}'.`);
    }
    const authExec = pgScalar(`
      SELECT has_function_privilege('authenticated', '${fnSignature}', 'EXECUTE')::text
    `);
    if (authMayExecute) {
      assert(authExec === "t" || authExec === "true", `authenticated must EXECUTE ${label}, saw '${authExec}'.`);
    } else {
      assert(authExec === "f" || authExec === "false", `authenticated must not EXECUTE ${label}, saw '${authExec}'.`);
    }
    if (serviceMayExecute !== undefined) {
      const serviceExec = pgScalar(`
        SELECT has_function_privilege('service_role', '${fnSignature}', 'EXECUTE')::text
      `);
      if (serviceMayExecute) {
        assert(
          serviceExec === "t" || serviceExec === "true",
          `service_role must EXECUTE ${label}, saw '${serviceExec}'.`,
        );
      } else {
        assert(
          serviceExec === "f" || serviceExec === "false",
          `service_role must not EXECUTE ${label}, saw '${serviceExec}'.`,
        );
      }
    }
  }

  assertStockLedgerRpcContract("reject_stock_ledger_mutation", "public.reject_stock_ledger_mutation()", {
    searchPathIncludesPublic: false,
    anonMayExecute: false,
    authMayExecute: false,
  });
  assertStockLedgerRpcContract(
    "admin_adjust_product_stock",
    "public.admin_adjust_product_stock(uuid, integer, text, text)",
    {
      searchPathIncludesPublic: true,
      anonMayExecute: false,
      authMayExecute: true,
      serviceMayExecute: true,
    },
  );
  assertStockLedgerRpcContract(
    "place_order",
    "public.place_order(text, text, text, text, text, text, text, text, text)",
    {
      searchPathIncludesPublic: true,
      anonMayExecute: false,
      authMayExecute: true,
    },
  );
  assertStockLedgerRpcContract("cancel_order", "public.cancel_order(uuid)", {
    searchPathIncludesPublic: true,
    anonMayExecute: false,
    authMayExecute: true,
  });
  assertStockLedgerRpcContract("expire_stale_orders", "public.expire_stale_orders()", {
    searchPathIncludesPublic: true,
    anonMayExecute: false,
    authMayExecute: false,
    serviceMayExecute: true,
  });
  assertStockLedgerRpcContract("mark_order_returned", "public.mark_order_returned(uuid)", {
    searchPathIncludesPublic: true,
    anonMayExecute: false,
    authMayExecute: true,
  });

  const ledgerAddress = {
    ...address,
    p_full_name: "Stock Ledger Fixture",
    p_phone: "9000000077",
  };

  async function placeStockLedgerOrder(keySuffix, quantity = stockLedgerQty) {
    await admin.from("order_attempts").delete().eq("user_id", ledgerAuth.user.id);
    await ledgerBuyer.from("cart_items").delete().eq("cart_id", ledgerCart.id);
    await ledgerBuyer.from("cart_items").insert({
      cart_id: ledgerCart.id,
      product_id: stockLedgerProductId,
      quantity,
    });
    const { data: id, error } = await ledgerBuyer.rpc("place_order", {
      ...ledgerAddress,
      p_idempotency_key: `p3-3e1-${stamp}-${keySuffix}`,
    });
    assert(!error && id, error?.message ?? `Could not place stock_ledger order ${keySuffix}.`);
    return id;
  }

  async function ledgerRowsForOrder(orderId) {
    const { data, error } = await admin
      .from("stock_ledger")
      .select("id, product_id, delta, reason, order_id, actor, created_at")
      .eq("order_id", orderId)
      .order("created_at", { ascending: true });
    assert(!error, error?.message ?? `Could not read stock_ledger for order ${orderId}.`);
    return data ?? [];
  }

  // Mover 1: place_order writes exact place row(s).
  const placeOrderId = await placeStockLedgerOrder("place");
  const placeRows = await ledgerRowsForOrder(placeOrderId);
  assert(placeRows.length === 1, `place_order should write 1 ledger row, saw ${placeRows.length}.`);
  assert(placeRows[0].product_id === stockLedgerProductId, "place ledger product_id mismatch.");
  assert(placeRows[0].delta === -stockLedgerQty, `place ledger delta should be -${stockLedgerQty}, saw ${placeRows[0].delta}.`);
  assert(placeRows[0].reason === "place", `place ledger reason should be place, saw ${placeRows[0].reason}.`);
  assert(placeRows[0].order_id === placeOrderId, "place ledger order_id mismatch.");
  assert(
    placeRows[0].actor === ledgerAuth.user.id || placeRows[0].actor === "guest",
    `place ledger actor unexpected: ${placeRows[0].actor}.`,
  );
  const { data: stockAfterPlace } = await admin.from("products").select("stock").eq("id", stockLedgerProductId).single();
  assert(
    stockAfterPlace.stock === stockLedgerStartStock - stockLedgerQty,
    `place should deduct stock, saw ${stockAfterPlace.stock}.`,
  );

  // RLS: anon / non-admin cannot read or mutate; admin can SELECT but not mutate.
  const anonLedgerClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: anonLedgerSelect, error: anonLedgerSelectError } = await anonLedgerClient
    .from("stock_ledger")
    .select("id")
    .eq("order_id", placeOrderId);
  assert(
    anonLedgerSelectError || (anonLedgerSelect ?? []).length === 0,
    "Anonymous visitors can SELECT stock_ledger.",
  );
  const anonLedgerInsert = await anonLedgerClient.from("stock_ledger").insert({
    product_id: stockLedgerProductId,
    delta: -1,
    reason: "adjust",
    order_id: null,
    actor: "anon",
  });
  assert(anonLedgerInsert.error, "Anonymous visitors can INSERT stock_ledger.");
  const anonLedgerUpdate = await anonLedgerClient
    .from("stock_ledger")
    .update({ delta: -99 })
    .eq("id", placeRows[0].id)
    .select("id");
  assert(
    anonLedgerUpdate.error || (anonLedgerUpdate.data ?? []).length === 0,
    "Anonymous visitors can UPDATE stock_ledger.",
  );
  const anonLedgerDelete = await anonLedgerClient
    .from("stock_ledger")
    .delete()
    .eq("id", placeRows[0].id)
    .select("id");
  assert(
    anonLedgerDelete.error || (anonLedgerDelete.data ?? []).length === 0,
    "Anonymous visitors can DELETE stock_ledger.",
  );

  const { data: buyerLedgerSelect, error: buyerLedgerSelectError } = await ledgerBuyer
    .from("stock_ledger")
    .select("id")
    .eq("order_id", placeOrderId);
  assert(
    buyerLedgerSelectError || (buyerLedgerSelect ?? []).length === 0,
    "A non-admin customer can SELECT stock_ledger.",
  );
  const buyerLedgerInsert = await ledgerBuyer.from("stock_ledger").insert({
    product_id: stockLedgerProductId,
    delta: -1,
    reason: "adjust",
    order_id: null,
    actor: "buyer",
  });
  assert(buyerLedgerInsert.error, "A non-admin customer can INSERT stock_ledger.");
  const buyerLedgerUpdate = await ledgerBuyer
    .from("stock_ledger")
    .update({ delta: -99 })
    .eq("id", placeRows[0].id)
    .select("id");
  assert(
    buyerLedgerUpdate.error || (buyerLedgerUpdate.data ?? []).length === 0,
    "A non-admin customer can UPDATE stock_ledger.",
  );
  const buyerLedgerDelete = await ledgerBuyer
    .from("stock_ledger")
    .delete()
    .eq("id", placeRows[0].id)
    .select("id");
  assert(
    buyerLedgerDelete.error || (buyerLedgerDelete.data ?? []).length === 0,
    "A non-admin customer can DELETE stock_ledger.",
  );

  const { data: adminLedgerSelect, error: adminLedgerSelectError } = await other
    .from("stock_ledger")
    .select("id, product_id, delta, reason, order_id")
    .eq("order_id", placeOrderId);
  assert(
    !adminLedgerSelectError && (adminLedgerSelect ?? []).some((row) => row.id === placeRows[0].id),
    adminLedgerSelectError?.message ?? "Admin could not SELECT stock_ledger.",
  );
  const adminLedgerInsert = await other.from("stock_ledger").insert({
    product_id: stockLedgerProductId,
    delta: -1,
    reason: "adjust",
    order_id: null,
    actor: "admin-client",
  });
  assert(adminLedgerInsert.error, "Admin direct INSERT on stock_ledger must be denied.");
  const adminLedgerUpdate = await other
    .from("stock_ledger")
    .update({ delta: -99 })
    .eq("id", placeRows[0].id)
    .select("id");
  assert(
    adminLedgerUpdate.error || (adminLedgerUpdate.data ?? []).length === 0,
    "Admin direct UPDATE on stock_ledger must be denied.",
  );
  const adminLedgerDelete = await other
    .from("stock_ledger")
    .delete()
    .eq("id", placeRows[0].id)
    .select("id");
  assert(
    adminLedgerDelete.error || (adminLedgerDelete.data ?? []).length === 0,
    "Admin direct DELETE on stock_ledger must be denied.",
  );
  const { data: placeRowAfterClientMutations } = await admin
    .from("stock_ledger")
    .select("id, delta")
    .eq("id", placeRows[0].id)
    .maybeSingle();
  assert(
    placeRowAfterClientMutations?.id === placeRows[0].id && placeRowAfterClientMutations.delta === -stockLedgerQty,
    "Client mutation attempts changed a place ledger row.",
  );

  // Append-only: BEFORE UPDATE rejects every mutation (including service-role/SQL),
  // except the orders ON DELETE SET NULL carve-out exercised below.
  // Direct DELETE is revoked for anon/authenticated clients above; product ON DELETE
  // CASCADE still removes ledger rows (no BEFORE DELETE trigger — by design).
  pgMustFail(
    `UPDATE public.stock_ledger SET delta = -1 WHERE id = '${placeRows[0].id}'`,
    "stock_ledger is append-only",
  );
  pgMustFail(
    `UPDATE public.stock_ledger SET order_id = NULL WHERE id = '${placeRows[0].id}'`,
    "stock_ledger is append-only",
  );
  pgMustFail(
    `UPDATE public.stock_ledger SET actor = 'tampered' WHERE id = '${placeRows[0].id}'`,
    "stock_ledger is append-only",
  );
  const serviceLedgerUpdate = await admin
    .from("stock_ledger")
    .update({ actor: "tampered" })
    .eq("id", placeRows[0].id)
    .select("id");
  assert(
    serviceLedgerUpdate.error || (serviceLedgerUpdate.data ?? []).length === 0,
    "Service-role UPDATE on stock_ledger must be blocked by the append-only trigger.",
  );
  if (serviceLedgerUpdate.error) {
    assert(
      String(serviceLedgerUpdate.error.message).toLowerCase().includes("append-only"),
      `Service-role UPDATE error unexpected: ${serviceLedgerUpdate.error.message}`,
    );
  }
  const { data: placeRowAfterSqlMutations } = await admin
    .from("stock_ledger")
    .select("id, delta, actor")
    .eq("id", placeRows[0].id)
    .single();
  assert(
    placeRowAfterSqlMutations?.delta === -stockLedgerQty &&
      placeRowAfterSqlMutations.actor === placeRows[0].actor,
    "Append-only UPDATE attempts changed the place ledger row.",
  );

  // Mover 2: cancel_order writes exact cancel row(s).
  const { error: cancelLedgerError } = await ledgerBuyer.rpc("cancel_order", { p_order: placeOrderId });
  assert(!cancelLedgerError, cancelLedgerError?.message ?? "cancel_order failed for stock_ledger fixture.");
  const cancelRows = await ledgerRowsForOrder(placeOrderId);
  const cancelOnly = cancelRows.filter((row) => row.reason === "cancel");
  assert(cancelOnly.length === 1, `cancel_order should write 1 cancel row, saw ${cancelOnly.length}.`);
  assert(cancelOnly[0].product_id === stockLedgerProductId, "cancel ledger product_id mismatch.");
  assert(cancelOnly[0].delta === stockLedgerQty, `cancel ledger delta should be ${stockLedgerQty}, saw ${cancelOnly[0].delta}.`);
  assert(cancelOnly[0].order_id === placeOrderId, "cancel ledger order_id mismatch.");
  assert(
    cancelOnly[0].actor === ledgerAuth.user.id || cancelOnly[0].actor === "system",
    `cancel ledger actor unexpected: ${cancelOnly[0].actor}.`,
  );
  const { data: stockAfterCancel } = await admin.from("products").select("stock").eq("id", stockLedgerProductId).single();
  assert(
    stockAfterCancel.stock === stockLedgerStartStock,
    `cancel should restore stock to ${stockLedgerStartStock}, saw ${stockAfterCancel.stock}.`,
  );

  // Narrow ON DELETE SET NULL carve-out on order_id.
  const setNullOrderId = await placeStockLedgerOrder("set-null");
  const setNullPlaceRows = await ledgerRowsForOrder(setNullOrderId);
  assert(setNullPlaceRows.length === 1, "set-null fixture missing place ledger row.");
  const setNullLedgerId = setNullPlaceRows[0].id;
  const setNullSnapshot = { ...setNullPlaceRows[0] };
  pgMustFail(
    `UPDATE public.stock_ledger SET order_id = NULL WHERE id = '${setNullLedgerId}'`,
    "stock_ledger is append-only",
  );
  pgMustFail(
    `UPDATE public.stock_ledger SET reason = 'adjust' WHERE id = '${setNullLedgerId}'`,
    "stock_ledger is append-only",
  );
  const { error: deleteOrderForSetNullError } = await admin.from("orders").delete().eq("id", setNullOrderId);
  assert(!deleteOrderForSetNullError, deleteOrderForSetNullError?.message ?? "Deleting order for SET NULL carve-out failed.");
  const { data: setNullAfterDelete, error: setNullAfterDeleteError } = await admin
    .from("stock_ledger")
    .select("id, product_id, delta, reason, order_id, actor, created_at")
    .eq("id", setNullLedgerId)
    .single();
  assert(!setNullAfterDeleteError && setNullAfterDelete, setNullAfterDeleteError?.message ?? "Ledger row missing after order delete.");
  assert(setNullAfterDelete.order_id == null, "order delete must SET NULL stock_ledger.order_id.");
  assert(setNullAfterDelete.product_id === setNullSnapshot.product_id, "SET NULL carve-out changed product_id.");
  assert(setNullAfterDelete.delta === setNullSnapshot.delta, "SET NULL carve-out changed delta.");
  assert(setNullAfterDelete.reason === setNullSnapshot.reason, "SET NULL carve-out changed reason.");
  assert(setNullAfterDelete.actor === setNullSnapshot.actor, "SET NULL carve-out changed actor.");
  assert(
    new Date(setNullAfterDelete.created_at).getTime() === new Date(setNullSnapshot.created_at).getTime(),
    "SET NULL carve-out changed created_at.",
  );
  // After order_id is already null, further mutation still raises.
  pgMustFail(
    `UPDATE public.stock_ledger SET delta = ${setNullSnapshot.delta - 1} WHERE id = '${setNullLedgerId}'`,
    "stock_ledger is append-only",
  );

  // Restore stock after the deleted (un-cancelled) place that SET NULL left deducted.
  await admin.from("products").update({ stock: stockLedgerStartStock }).eq("id", stockLedgerProductId);

  // Mover 3: expire_stale_orders writes exact expire row(s).
  const expireOrderId = await placeStockLedgerOrder("expire");
  await admin
    .from("orders")
    .update({ created_at: new Date(Date.now() - 31 * 60 * 1000).toISOString() })
    .eq("id", expireOrderId);
  const { data: stockBeforeExpire } = await admin.from("products").select("stock").eq("id", stockLedgerProductId).single();
  const { error: expireLedgerError } = await admin.rpc("expire_stale_orders");
  assert(!expireLedgerError, expireLedgerError?.message ?? "expire_stale_orders failed for stock_ledger fixture.");
  const expireRows = await ledgerRowsForOrder(expireOrderId);
  const expireOnly = expireRows.filter((row) => row.reason === "expire");
  assert(expireOnly.length === 1, `expire_stale_orders should write 1 expire row, saw ${expireOnly.length}.`);
  assert(expireOnly[0].product_id === stockLedgerProductId, "expire ledger product_id mismatch.");
  assert(expireOnly[0].delta === stockLedgerQty, `expire ledger delta should be ${stockLedgerQty}, saw ${expireOnly[0].delta}.`);
  assert(expireOnly[0].order_id === expireOrderId, "expire ledger order_id mismatch.");
  assert(expireOnly[0].actor === "cron", `expire ledger actor should be cron, saw ${expireOnly[0].actor}.`);
  const { data: stockAfterExpire } = await admin.from("products").select("stock").eq("id", stockLedgerProductId).single();
  assert(
    stockAfterExpire.stock === stockBeforeExpire.stock + stockLedgerQty,
    `expire should restore ${stockLedgerQty} units, was ${stockBeforeExpire.stock}, now ${stockAfterExpire.stock}.`,
  );
  const { data: expiredOrderRow } = await admin.from("orders").select("status").eq("id", expireOrderId).single();
  assert(expiredOrderRow?.status === "expired", `expire fixture status should be expired, saw ${expiredOrderRow?.status}.`);

  // Mover 4: mark_order_returned writes exact return row(s).
  const returnOrderId = await placeStockLedgerOrder("return");
  await admin.from("orders").update({ payment_status: "paid" }).eq("id", returnOrderId);
  await admin.from("shipments").upsert({
    order_id: returnOrderId,
    provider: "shiprocket",
    status: "delivered",
    awb: `LEDGER-AWB-${stamp}`,
    updated_at: new Date().toISOString(),
  });
  const { data: stockBeforeReturnLedger } = await admin
    .from("products")
    .select("stock")
    .eq("id", stockLedgerProductId)
    .single();
  const returnRpc = await other.rpc("mark_order_returned", { p_order: returnOrderId });
  assert(!returnRpc.error, returnRpc.error?.message ?? "mark_order_returned failed for stock_ledger fixture.");
  const returnRows = await ledgerRowsForOrder(returnOrderId);
  const returnOnly = returnRows.filter((row) => row.reason === "return");
  assert(returnOnly.length === 1, `mark_order_returned should write 1 return row, saw ${returnOnly.length}.`);
  assert(returnOnly[0].product_id === stockLedgerProductId, "return ledger product_id mismatch.");
  assert(returnOnly[0].delta === stockLedgerQty, `return ledger delta should be ${stockLedgerQty}, saw ${returnOnly[0].delta}.`);
  assert(returnOnly[0].order_id === returnOrderId, "return ledger order_id mismatch.");
  assert(
    returnOnly[0].actor === created[1] || returnOnly[0].actor === "admin",
    `return ledger actor unexpected: ${returnOnly[0].actor}.`,
  );
  const { data: stockAfterReturnLedger } = await admin
    .from("products")
    .select("stock")
    .eq("id", stockLedgerProductId)
    .single();
  assert(
    stockAfterReturnLedger.stock === stockBeforeReturnLedger.stock + stockLedgerQty,
    `return should restore ${stockLedgerQty} units, was ${stockBeforeReturnLedger.stock}, now ${stockAfterReturnLedger.stock}.`,
  );

  // Mover 5: admin_adjust_product_stock writes exact adjust row (order_id null).
  const { data: stockBeforeAdjust } = await admin.from("products").select("stock").eq("id", stockLedgerProductId).single();
  const adjustNewStock = stockBeforeAdjust.stock + 3;
  const { data: adjustResult, error: adjustError } = await other.rpc("admin_adjust_product_stock", {
    p_product_id: stockLedgerProductId,
    p_new_stock: adjustNewStock,
    p_reason: "adjust",
  });
  assert(!adjustError, adjustError?.message ?? "admin_adjust_product_stock failed.");
  assert(adjustResult?.delta === 3, `adjust RPC delta should be 3, saw ${JSON.stringify(adjustResult)}.`);
  assert(adjustResult?.old_stock === stockBeforeAdjust.stock, "adjust RPC old_stock mismatch.");
  assert(adjustResult?.new_stock === adjustNewStock, "adjust RPC new_stock mismatch.");
  const { data: adjustRows, error: adjustRowsError } = await admin
    .from("stock_ledger")
    .select("id, product_id, delta, reason, order_id, actor")
    .eq("product_id", stockLedgerProductId)
    .eq("reason", "adjust")
    .order("created_at", { ascending: false })
    .limit(1);
  assert(!adjustRowsError && (adjustRows ?? []).length === 1, adjustRowsError?.message ?? "adjust ledger row missing.");
  assert(adjustRows[0].delta === 3, `adjust ledger delta should be 3, saw ${adjustRows[0].delta}.`);
  assert(adjustRows[0].order_id == null, "adjust ledger order_id must be null.");
  assert(
    adjustRows[0].actor === created[1] || adjustRows[0].actor === "admin",
    `adjust ledger actor unexpected: ${adjustRows[0].actor}.`,
  );
  const { data: stockAfterAdjust } = await admin.from("products").select("stock").eq("id", stockLedgerProductId).single();
  assert(stockAfterAdjust.stock === adjustNewStock, `adjust should set stock to ${adjustNewStock}, saw ${stockAfterAdjust.stock}.`);

  // Zero-delta adjust writes no ledger row.
  const { data: zeroAdjust, error: zeroAdjustError } = await other.rpc("admin_adjust_product_stock", {
    p_product_id: stockLedgerProductId,
    p_new_stock: adjustNewStock,
    p_reason: "adjust",
  });
  assert(!zeroAdjustError, zeroAdjustError?.message ?? "zero-delta admin_adjust_product_stock failed.");
  assert(zeroAdjust?.delta === 0, `zero-delta adjust should return delta 0, saw ${JSON.stringify(zeroAdjust)}.`);
  const { data: adjustRowsAfterZero, error: adjustRowsAfterZeroError } = await admin
    .from("stock_ledger")
    .select("id")
    .eq("product_id", stockLedgerProductId)
    .eq("reason", "adjust");
  assert(!adjustRowsAfterZeroError, adjustRowsAfterZeroError?.message ?? "Could not recount adjust rows.");
  assert(
    (adjustRowsAfterZero ?? []).length === 1,
    `zero-delta adjust must not write another ledger row, saw ${(adjustRowsAfterZero ?? []).length}.`,
  );

  // Cleanup stock_ledger fixtures before demote (orders cascade via created[] later; product CASCADE clears ledger).
  await admin.from("shipments").delete().eq("order_id", returnOrderId);
  await admin.from("orders").delete().eq("user_id", ledgerAuth.user.id);
  await admin.from("products").delete().eq("id", stockLedgerProductId);
  const { data: leftoverLedger } = await admin
    .from("stock_ledger")
    .select("id")
    .eq("product_id", stockLedgerProductId);
  assert((leftoverLedger ?? []).length === 0, "stock_ledger rows remained after product delete.");

  // Phase 3 PR 3E.2: bulk-catalog — RLS deny non-admin bulk stock/status; admin bulk reason + selected-only.
  const bulkSelectedId = "b9999999-9999-4999-8999-999999999991";
  const bulkSiblingId = "b9999999-9999-4999-8999-999999999992";
  const bulkSelectedSlug = `bulk-selected-${stamp}`;
  const bulkSiblingSlug = `bulk-sibling-${stamp}`;
  const bulkStartStock = 12;
  const bulkTargetStock = 20;

  const { error: bulkSelectedInsertError } = await admin.from("products").insert({
    ...productRow,
    id: bulkSelectedId,
    name: "Bulk Catalog Selected",
    slug: bulkSelectedSlug,
    price_cents: 2100,
    stock: bulkStartStock,
    published: false,
  });
  assert(!bulkSelectedInsertError, bulkSelectedInsertError?.message ?? "Could not insert bulk selected fixture.");
  const { error: bulkSiblingInsertError } = await admin.from("products").insert({
    ...productRow,
    id: bulkSiblingId,
    name: "Bulk Catalog Sibling",
    slug: bulkSiblingSlug,
    price_cents: 2200,
    stock: bulkStartStock,
    published: false,
  });
  assert(!bulkSiblingInsertError, bulkSiblingInsertError?.message ?? "Could not insert bulk sibling fixture.");

  const bulkAnon = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });

  // Non-admin customer denied: admin_adjust_product_stock reason=bulk.
  const customerBulkRpc = await buyer.rpc("admin_adjust_product_stock", {
    p_product_id: bulkSelectedId,
    p_new_stock: bulkTargetStock,
    p_reason: "bulk",
  });
  assert(customerBulkRpc.error, "Authenticated customer can call admin_adjust_product_stock with reason bulk.");
  assert(
    String(customerBulkRpc.error.message).toLowerCase().includes("insufficient_privilege") ||
      String(customerBulkRpc.error.message).toLowerCase().includes("42501") ||
      String(customerBulkRpc.error.code ?? "").includes("42501"),
    `Customer bulk RPC error unexpected: ${customerBulkRpc.error.message}`,
  );

  // Anonymous denied: admin_adjust_product_stock reason=bulk.
  const anonBulkRpc = await bulkAnon.rpc("admin_adjust_product_stock", {
    p_product_id: bulkSelectedId,
    p_new_stock: bulkTargetStock,
    p_reason: "bulk",
  });
  assert(anonBulkRpc.error, "Anonymous visitors can call admin_adjust_product_stock with reason bulk.");

  // Non-admin customer denied: bulk update products.published via RLS.
  const customerBulkPublish = await buyer
    .from("products")
    .update({ published: true })
    .in("id", [bulkSelectedId])
    .select("id");
  assert(
    customerBulkPublish.error || (customerBulkPublish.data ?? []).length === 0,
    "Authenticated customer can bulk-update products.published.",
  );
  const anonBulkPublish = await bulkAnon
    .from("products")
    .update({ published: true })
    .in("id", [bulkSelectedId])
    .select("id");
  assert(
    anonBulkPublish.error || (anonBulkPublish.data ?? []).length === 0,
    "Anonymous visitors can bulk-update products.published.",
  );
  const { data: bulkAfterDeniedPublish } = await admin
    .from("products")
    .select("id, published, stock")
    .in("id", [bulkSelectedId, bulkSiblingId])
    .order("id", { ascending: true });
  assert((bulkAfterDeniedPublish ?? []).length === 2, "Bulk fixtures missing after denied publish attempts.");
  for (const row of bulkAfterDeniedPublish) {
    assert(row.published === false, `Denied publish mutated published for ${row.id}.`);
    assert(row.stock === bulkStartStock, `Denied bulk RPC mutated stock for ${row.id}.`);
  }

  // Admin bulk stock adjust: updates products.stock + stock_ledger reason=bulk with accurate delta/before/after/actor.
  const { data: bulkAdjustResult, error: bulkAdjustError } = await other.rpc("admin_adjust_product_stock", {
    p_product_id: bulkSelectedId,
    p_new_stock: bulkTargetStock,
    p_reason: "bulk",
  });
  assert(!bulkAdjustError, bulkAdjustError?.message ?? "Admin bulk admin_adjust_product_stock failed.");
  assert(
    bulkAdjustResult?.old_stock === bulkStartStock,
    `bulk RPC old_stock (before) should be ${bulkStartStock}, saw ${JSON.stringify(bulkAdjustResult)}.`,
  );
  assert(
    bulkAdjustResult?.new_stock === bulkTargetStock,
    `bulk RPC new_stock (after) should be ${bulkTargetStock}, saw ${JSON.stringify(bulkAdjustResult)}.`,
  );
  assert(
    bulkAdjustResult?.delta === bulkTargetStock - bulkStartStock,
    `bulk RPC delta should be ${bulkTargetStock - bulkStartStock}, saw ${JSON.stringify(bulkAdjustResult)}.`,
  );
  const { data: bulkStockRow } = await admin.from("products").select("stock").eq("id", bulkSelectedId).single();
  assert(
    bulkStockRow?.stock === bulkTargetStock,
    `Admin bulk adjust should set stock to ${bulkTargetStock}, saw ${bulkStockRow?.stock}.`,
  );
  const { data: bulkLedgerRows, error: bulkLedgerRowsError } = await admin
    .from("stock_ledger")
    .select("id, product_id, delta, reason, order_id, actor")
    .eq("product_id", bulkSelectedId)
    .eq("reason", "bulk")
    .order("created_at", { ascending: false })
    .limit(1);
  assert(!bulkLedgerRowsError && (bulkLedgerRows ?? []).length === 1, bulkLedgerRowsError?.message ?? "bulk ledger row missing.");
  assert(bulkLedgerRows[0].delta === bulkTargetStock - bulkStartStock, `bulk ledger delta mismatch: ${bulkLedgerRows[0].delta}.`);
  assert(bulkLedgerRows[0].order_id == null, "bulk ledger order_id must be null.");
  assert(
    bulkLedgerRows[0].actor === created[1] || bulkLedgerRows[0].actor === "admin",
    `bulk ledger actor (actor_user_id) unexpected: ${bulkLedgerRows[0].actor}.`,
  );
  const { data: siblingStockUnchanged } = await admin.from("products").select("stock").eq("id", bulkSiblingId).single();
  assert(
    siblingStockUnchanged?.stock === bulkStartStock,
    `Sibling stock must stay ${bulkStartStock} after selected-only bulk adjust, saw ${siblingStockUnchanged?.stock}.`,
  );

  // Zero-delta bulk writes no additional ledger row.
  const { data: zeroBulk, error: zeroBulkError } = await other.rpc("admin_adjust_product_stock", {
    p_product_id: bulkSelectedId,
    p_new_stock: bulkTargetStock,
    p_reason: "bulk",
  });
  assert(!zeroBulkError, zeroBulkError?.message ?? "zero-delta bulk adjust failed.");
  assert(zeroBulk?.delta === 0, `zero-delta bulk should return delta 0, saw ${JSON.stringify(zeroBulk)}.`);
  const { data: bulkLedgerAfterZero, error: bulkLedgerAfterZeroError } = await admin
    .from("stock_ledger")
    .select("id")
    .eq("product_id", bulkSelectedId)
    .eq("reason", "bulk");
  assert(!bulkLedgerAfterZeroError, bulkLedgerAfterZeroError?.message ?? "Could not recount bulk ledger rows.");
  assert(
    (bulkLedgerAfterZero ?? []).length === 1,
    `zero-delta bulk must not write another ledger row, saw ${(bulkLedgerAfterZero ?? []).length}.`,
  );

  // Admin bulk status (published) updates selected fixture only; sibling untouched.
  const adminBulkPublish = await other
    .from("products")
    .update({ published: true })
    .in("id", [bulkSelectedId])
    .select("id, published");
  assert(!adminBulkPublish.error, adminBulkPublish.error?.message ?? "Admin bulk publish failed.");
  assert(
    (adminBulkPublish.data ?? []).length === 1 && adminBulkPublish.data[0].id === bulkSelectedId,
    `Admin bulk publish should touch only selected id, saw ${JSON.stringify(adminBulkPublish.data)}.`,
  );
  const { data: bulkStatusRows } = await admin
    .from("products")
    .select("id, published")
    .in("id", [bulkSelectedId, bulkSiblingId]);
  const selectedStatus = (bulkStatusRows ?? []).find((row) => row.id === bulkSelectedId);
  const siblingStatus = (bulkStatusRows ?? []).find((row) => row.id === bulkSiblingId);
  assert(selectedStatus?.published === true, "Selected fixture should be published after admin bulk update.");
  assert(siblingStatus?.published === false, "Sibling fixture must remain unpublished after selected-only bulk publish.");

  // Negative resulting stock rejected by DB RPC.
  const negativeBulk = await other.rpc("admin_adjust_product_stock", {
    p_product_id: bulkSelectedId,
    p_new_stock: -1,
    p_reason: "bulk",
  });
  assert(negativeBulk.error, "Admin bulk adjust accepted negative stock.");
  assert(
    String(negativeBulk.error.message).toLowerCase().includes("negative"),
    `Negative bulk stock error unexpected: ${negativeBulk.error.message}`,
  );
  const { data: stockAfterNegative } = await admin.from("products").select("stock").eq("id", bulkSelectedId).single();
  assert(
    stockAfterNegative?.stock === bulkTargetStock,
    `Negative bulk attempt must leave stock at ${bulkTargetStock}, saw ${stockAfterNegative?.stock}.`,
  );

  // Cleanup bulk-catalog fixtures (product CASCADE clears ledger rows).
  await admin.from("products").delete().in("id", [bulkSelectedId, bulkSiblingId]);
  const { data: leftoverBulkLedger } = await admin
    .from("stock_ledger")
    .select("id")
    .in("product_id", [bulkSelectedId, bulkSiblingId]);
  assert((leftoverBulkLedger ?? []).length === 0, "bulk stock_ledger rows remained after product delete.");
  const { data: leftoverBulkProducts } = await admin
    .from("products")
    .select("id")
    .in("id", [bulkSelectedId, bulkSiblingId]);
  assert((leftoverBulkProducts ?? []).length === 0, "bulk fixture products remained after cleanup.");

  // =============================================================================
  // Phase 3 PR 3E.3: discount_codes — signature, RLS, quote/place matrix, idempotency
  // =============================================================================
  const placeOrder9Fn =
    "public.place_order(text, text, text, text, text, text, text, text, text)";
  const quoteAmounts4Fn = "public.quote_amounts(integer, text, uuid, text)";

  assert(
    pgScalar(`
      SELECT COUNT(*)::text
      FROM pg_proc
      WHERE oid = '${placeOrder9Fn}'::regprocedure
    `) === "1",
    "Expected exactly one public.place_order(9-arg) overload via regprocedure.",
  );
  assert(
    pgScalar(`
      SELECT COUNT(*)::text
      FROM pg_proc
      WHERE proname = 'place_order'
        AND pronamespace = 'public'::regnamespace
    `) === "1",
    "Expected zero leftover place_order overloads (count(*) = 1).",
  );
  assert(
    pgScalar(`
      SELECT pronargs::text
      FROM pg_proc
      WHERE oid = '${placeOrder9Fn}'::regprocedure
    `) === "9",
    "place_order must have 9 arguments (p_discount_code text default null).",
  );
  assert(
    pgScalar(`
      SELECT COUNT(*)::text
      FROM pg_proc
      WHERE oid = '${quoteAmounts4Fn}'::regprocedure
    `) === "1",
    "Expected exactly one public.quote_amounts(integer, text, uuid, text) overload.",
  );
  assert(
    pgScalar(`
      SELECT COUNT(*)::text
      FROM pg_proc
      WHERE proname = 'quote_amounts'
        AND pronamespace = 'public'::regnamespace
    `) === "1",
    "Expected zero leftover quote_amounts overloads (count(*) = 1).",
  );

  for (const [label, fnSignature, authMayExecute] of [
    ["place_order", placeOrder9Fn, true],
    ["quote_amounts", quoteAmounts4Fn, false],
  ]) {
    const prosecdef = pgScalar(`
      SELECT prosecdef::text
      FROM pg_proc
      WHERE oid = '${fnSignature}'::regprocedure
    `);
    assert(
      prosecdef === "t" || prosecdef === "true",
      `${label} must be SECURITY DEFINER, saw '${prosecdef}'.`,
    );
    const searchPath = pgScalar(`
      SELECT coalesce(array_to_string(proconfig, ','), '')
      FROM pg_proc
      WHERE oid = '${fnSignature}'::regprocedure
    `);
    assert(
      searchPath.toLowerCase().includes("search_path=public") ||
        searchPath.toLowerCase().includes("search_path = public"),
      `${label} must pin search_path, saw '${searchPath}'.`,
    );
    const publicExec = pgScalar(`
      SELECT has_function_privilege('public', '${fnSignature}', 'EXECUTE')::text
    `);
    assert(
      publicExec === "f" || publicExec === "false",
      `PUBLIC must not EXECUTE ${label}, saw '${publicExec}'.`,
    );
    const anonExec = pgScalar(`
      SELECT has_function_privilege('anon', '${fnSignature}', 'EXECUTE')::text
    `);
    assert(
      anonExec === "f" || anonExec === "false",
      `anon must not EXECUTE ${label}, saw '${anonExec}'.`,
    );
    const authExec = pgScalar(`
      SELECT has_function_privilege('authenticated', '${fnSignature}', 'EXECUTE')::text
    `);
    if (authMayExecute) {
      assert(
        authExec === "t" || authExec === "true",
        `authenticated must EXECUTE ${label}, saw '${authExec}'.`,
      );
    } else {
      assert(
        authExec === "f" || authExec === "false",
        `authenticated must not EXECUTE ${label}, saw '${authExec}'.`,
      );
    }
  }

  const discountStamp = Date.now();
  const discountCodesCreated = [];
  const discountBuyerEmail = `disc.buyer.${discountStamp}@earthhitta.test`;
  const discountPassword = "ritual-test-pass";
  let discountBuyerUserId = null;
  let discountBuyer = null;
  let discountCart = null;

  try {
    const { data: discAuth, error: discAuthError } = await admin.auth.admin.createUser({
      email: discountBuyerEmail,
      password: discountPassword,
      email_confirm: true,
      user_metadata: { full_name: "Discount Fixture Buyer" },
    });
    assert(!discAuthError && discAuth?.user, discAuthError?.message ?? "Could not create discount fixture buyer.");
    discountBuyerUserId = discAuth.user.id;
    created.push(discountBuyerUserId);

    discountBuyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const discSignIn = await discountBuyer.auth.signInWithPassword({
      email: discountBuyerEmail,
      password: discountPassword,
    });
    assert(!discSignIn.error, discSignIn.error?.message ?? "Discount fixture buyer could not sign in.");
    const { data: discCartRow, error: discCartError } = await discountBuyer.from("carts").select("id").single();
    assert(!discCartError && discCartRow, "Discount fixture buyer did not receive a bag.");
    discountCart = discCartRow;

    const discountAddress = {
      p_full_name: "Discount Fixture",
      p_line1: "12 Promo Lane",
      p_city: "Kochi",
      p_region: "KL",
      p_postal_code: "682001",
      p_country: "IN",
    };

    const anonDiscount = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });

    async function insertDiscountCode(row) {
      const { data, error } = await admin.from("discount_codes").insert(row).select("id, code, used_count").single();
      assert(!error && data, error?.message ?? `Could not insert discount code ${row.code}.`);
      discountCodesCreated.push(data.id);
      return data;
    }

    async function quoteViaSql(subtotal, code = null, userId = null, email = null) {
      const codeSql = code == null ? "NULL" : `'${String(code).replace(/'/g, "''")}'`;
      const userSql = userId == null ? "NULL" : `'${userId}'::uuid`;
      const emailSql = email == null ? "NULL" : `'${String(email).replace(/'/g, "''")}'`;
      const raw = pgScalar(`
        SELECT row_to_json(q)::text
        FROM public.quote_amounts(${Number(subtotal)}, ${codeSql}, ${userSql}, ${emailSql}) q
      `);
      assert(raw, `quote_amounts returned empty for subtotal=${subtotal} code=${code}.`);
      return JSON.parse(raw);
    }

    function quoteMustFail(subtotal, code, needle) {
      pgMustFail(
        `SELECT * FROM public.quote_amounts(${Number(subtotal)}, '${String(code).replace(/'/g, "''")}', NULL, NULL)`,
        needle,
      );
    }

    async function placeDiscountOrder(keySuffix, code, quantity = 7) {
      await admin.from("order_attempts").delete().eq("user_id", discountBuyerUserId);
      await admin.from("products").update({ stock: startingStock + 50 }).eq("id", productId);
      await discountBuyer.from("cart_items").delete().eq("cart_id", discountCart.id);
      await discountBuyer.from("cart_items").insert({
        cart_id: discountCart.id,
        product_id: productId,
        quantity,
      });
      const args = {
        ...discountAddress,
        p_phone: "9000000088",
        p_idempotency_key: `p3-3e3-${discountStamp}-${keySuffix}`,
      };
      if (code != null) {
        args.p_discount_code = code;
      }
      return discountBuyer.rpc("place_order", args);
    }

    // --- Admin-only RLS: discount_codes + discount_redemptions -----------------
    const rlsProbe = await insertDiscountCode({
      code: `RLS${discountStamp}`,
      discount_type: "percent",
      discount_value: 5,
      active: true,
    });

    function anonPermissionDenied(result, label) {
      const message = String(result.error?.message ?? "");
      const code = String(result.error?.code ?? "");
      assert(result.error, `${label} must fail closed for anon (REVOKE ALL).`);
      assert(
        /permission denied/i.test(message) || code === "42501",
        `${label} expected permission denied / 42501, saw message='${message}' code='${code}'.`,
      );
      assert((result.data ?? []).length === 0, `${label} must return no rows for anon.`);
    }

    // Anon: REVOKE ALL on discount_codes / discount_redemptions — SELECT is permission denied, not empty RLS.
    const anonSelectCodes = await anonDiscount.from("discount_codes").select("id").eq("id", rlsProbe.id);
    anonPermissionDenied(anonSelectCodes, "Anon SELECT discount_codes");

    // Authenticated non-admin: GRANT SELECT exists; admin-only RLS returns zero rows (no grant error).
    const customerSelectCodes = await discountBuyer.from("discount_codes").select("id").eq("id", rlsProbe.id);
    assert(!customerSelectCodes.error, customerSelectCodes.error?.message ?? "Non-admin SELECT discount_codes should not grant-fail.");
    assert((customerSelectCodes.data ?? []).length === 0, "Non-admin customer must not SELECT discount_codes.");

    const anonInsertCodes = await anonDiscount.from("discount_codes").insert({
      code: `ANON${discountStamp}`,
      discount_type: "fixed",
      discount_value: 100,
    });
    anonPermissionDenied(anonInsertCodes, "Anon INSERT discount_codes");

    const anonUpdateCodes = await anonDiscount
      .from("discount_codes")
      .update({ active: false })
      .eq("id", rlsProbe.id)
      .select("id");
    anonPermissionDenied(anonUpdateCodes, "Anon UPDATE discount_codes");

    const anonDeleteCodes = await anonDiscount.from("discount_codes").delete().eq("id", rlsProbe.id).select("id");
    anonPermissionDenied(anonDeleteCodes, "Anon DELETE discount_codes");

    const customerInsertCodes = await discountBuyer.from("discount_codes").insert({
      code: `CUST${discountStamp}`,
      discount_type: "fixed",
      discount_value: 100,
    });
    assert(customerInsertCodes.error, "Customer INSERT into discount_codes should fail.");

    const customerUpdateCodes = await discountBuyer
      .from("discount_codes")
      .update({ active: false })
      .eq("id", rlsProbe.id)
      .select("id");
    assert(
      customerUpdateCodes.error || (customerUpdateCodes.data ?? []).length === 0,
      "Customer UPDATE discount_codes should fail closed.",
    );
    const { data: rlsStillActive } = await admin.from("discount_codes").select("active").eq("id", rlsProbe.id).single();
    assert(rlsStillActive?.active === true, "Customer must not flip discount_codes.active.");

    await discountBuyer.from("discount_codes").delete().eq("id", rlsProbe.id);
    const { data: rlsStillThere } = await admin.from("discount_codes").select("id").eq("id", rlsProbe.id).maybeSingle();
    assert(rlsStillThere?.id === rlsProbe.id, "Customer DELETE must not remove discount_codes.");

    const anonSelectRedemptions = await anonDiscount.from("discount_redemptions").select("id").limit(1);
    anonPermissionDenied(anonSelectRedemptions, "Anon SELECT discount_redemptions");

    const anonInsertRedemption = await anonDiscount.from("discount_redemptions").insert({
      discount_code_id: rlsProbe.id,
      order_id: "00000000-0000-4000-8000-000000000001",
      customer_email: discountBuyerEmail,
      discount_cents: 100,
    });
    anonPermissionDenied(anonInsertRedemption, "Anon INSERT discount_redemptions");

    // Authenticated non-admin: GRANT SELECT on redemptions; admin-only RLS returns zero rows.
    const customerSelectRedemptions = await discountBuyer.from("discount_redemptions").select("id").limit(1);
    assert(
      !customerSelectRedemptions.error,
      customerSelectRedemptions.error?.message ?? "Non-admin SELECT discount_redemptions should not grant-fail.",
    );
    assert((customerSelectRedemptions.data ?? []).length === 0, "Customer must not SELECT discount_redemptions.");

    const customerInsertRedemption = await discountBuyer.from("discount_redemptions").insert({
      discount_code_id: rlsProbe.id,
      order_id: "00000000-0000-4000-8000-000000000001",
      customer_email: discountBuyerEmail,
      discount_cents: 100,
    });
    assert(customerInsertRedemption.error, "Customer INSERT into discount_redemptions should fail.");

    // discount_codes_code_charset_chk rejects invalid charsets (must match normalizeDiscountCode).
    pgMustFail(
      `INSERT INTO public.discount_codes (code, discount_type, discount_value)
       VALUES ('BAD CODE', 'fixed', 100)`,
      "discount_codes_code_charset_chk",
    );
    pgMustFail(
      `INSERT INTO public.discount_codes (code, discount_type, discount_value)
       VALUES ('SAVE@10', 'fixed', 100)`,
      "discount_codes_code_charset_chk",
    );
    pgMustFail(
      `INSERT INTO public.discount_codes (code, discount_type, discount_value)
       VALUES ('SAVE,10', 'fixed', 100)`,
      "discount_codes_code_charset_chk",
    );
    pgMustFail(
      `INSERT INTO public.discount_codes (code, discount_type, discount_value)
       VALUES ('-SAVE10', 'fixed', 100)`,
      "discount_codes_code_charset_chk",
    );
    pgMustFail(
      `INSERT INTO public.discount_codes (code, discount_type, discount_value)
       VALUES ('X', 'fixed', 100)`,
      "discount_codes_code_charset_chk",
    );
    // Valid charset still inserts.
    const charsetOk = pgScalar(`
      INSERT INTO public.discount_codes (code, discount_type, discount_value)
      VALUES ('OK_${discountStamp}', 'fixed', 100)
      RETURNING id::text
    `);
    assert(charsetOk, "Valid charset code insert should succeed.");
    discountCodesCreated.push(charsetOk);

    // Admin (other is still promoted) can manage discount_codes and read redemptions.
    const adminInsertCode = await other
      .from("discount_codes")
      .insert({
        code: `ADM${discountStamp}`,
        discount_type: "fixed",
        discount_value: 100,
        active: true,
      })
      .select("id, code")
      .single();
    assert(!adminInsertCode.error && adminInsertCode.data, adminInsertCode.error?.message ?? "Admin INSERT discount_codes failed.");
    discountCodesCreated.push(adminInsertCode.data.id);

    const adminSelectCodes = await other.from("discount_codes").select("id").eq("id", adminInsertCode.data.id).single();
    assert(!adminSelectCodes.error && adminSelectCodes.data?.id, adminSelectCodes.error?.message ?? "Admin SELECT discount_codes failed.");

    const adminUpdateCode = await other
      .from("discount_codes")
      .update({ active: false })
      .eq("id", adminInsertCode.data.id)
      .select("id, active")
      .single();
    assert(!adminUpdateCode.error && adminUpdateCode.data?.active === false, adminUpdateCode.error?.message ?? "Admin UPDATE discount_codes failed.");

    const adminSelectRedemptions = await other.from("discount_redemptions").select("id").limit(1);
    assert(!adminSelectRedemptions.error, adminSelectRedemptions.error?.message ?? "Admin SELECT discount_redemptions failed.");

    const adminDeleteCode = await other.from("discount_codes").delete().eq("id", adminInsertCode.data.id);
    assert(!adminDeleteCode.error, adminDeleteCode.error?.message ?? "Admin DELETE discount_codes failed.");
    const adminIdx = discountCodesCreated.indexOf(adminInsertCode.data.id);
    if (adminIdx >= 0) discountCodesCreated.splice(adminIdx, 1);

    // --- Valid percent & fixed via quote_amounts + place_order -----------------
    // 7 × Mindful Herbal Tea = 22400 paise; shipping 0; tax 0 on local seed settings.
    const bagSubtotal = 22400;

    const percentCode = await insertDiscountCode({
      code: `PCT${discountStamp}`,
      discount_type: "percent",
      discount_value: 10,
      active: true,
    });
    const percentQuote = await quoteViaSql(bagSubtotal, percentCode.code, discountBuyerUserId, discountBuyerEmail);
    assert(percentQuote.discount_cents === 2240, `10% of 22400 should be 2240, saw ${percentQuote.discount_cents}.`);
    assert(percentQuote.total_cents === 20160, `Percent total should be 20160, saw ${percentQuote.total_cents}.`);
    assert(percentQuote.discount_code === percentCode.code, `Percent quote code mismatch: ${percentQuote.discount_code}.`);

    const { data: percentOrderId, error: percentOrderError } = await placeDiscountOrder("percent", percentCode.code);
    assert(!percentOrderError && percentOrderId, percentOrderError?.message ?? "Percent place_order failed.");
    const { data: percentOrder } = await admin
      .from("orders")
      .select("discount_code, discount_cents, total_cents, subtotal_cents")
      .eq("id", percentOrderId)
      .single();
    assert(percentOrder?.discount_code === percentCode.code, `orders.discount_code mismatch: ${percentOrder?.discount_code}.`);
    assert(percentOrder?.discount_cents === percentQuote.discount_cents, `orders.discount_cents ${percentOrder?.discount_cents} != quote ${percentQuote.discount_cents}.`);
    assert(percentOrder?.total_cents === percentQuote.total_cents, `orders.total_cents ${percentOrder?.total_cents} != quote ${percentQuote.total_cents}.`);
    assert(percentOrder?.subtotal_cents === bagSubtotal, `orders.subtotal_cents should be ${bagSubtotal}.`);

    const { data: percentRedemptions } = await admin
      .from("discount_redemptions")
      .select("id, order_id, discount_cents, discount_code_id")
      .eq("order_id", percentOrderId);
    assert((percentRedemptions ?? []).length === 1, `Expected 1 percent redemption, saw ${(percentRedemptions ?? []).length}.`);
    assert(percentRedemptions[0].discount_code_id === percentCode.id, "Percent redemption code id mismatch.");
    assert(percentRedemptions[0].discount_cents === 2240, `Percent redemption cents mismatch: ${percentRedemptions[0].discount_cents}.`);

    const { data: percentUsed } = await admin.from("discount_codes").select("used_count").eq("id", percentCode.id).single();
    assert(percentUsed?.used_count === 1, `Percent used_count should be 1, saw ${percentUsed?.used_count}.`);

    const fixedCode = await insertDiscountCode({
      code: `FIX${discountStamp}`,
      discount_type: "fixed",
      discount_value: 2500,
      active: true,
    });
    const fixedQuote = await quoteViaSql(bagSubtotal, fixedCode.code, discountBuyerUserId, discountBuyerEmail);
    assert(fixedQuote.discount_cents === 2500, `Fixed discount should be 2500, saw ${fixedQuote.discount_cents}.`);
    assert(fixedQuote.total_cents === 19900, `Fixed total should be 19900, saw ${fixedQuote.total_cents}.`);

    const { data: fixedOrderId, error: fixedOrderError } = await placeDiscountOrder("fixed", fixedCode.code);
    assert(!fixedOrderError && fixedOrderId, fixedOrderError?.message ?? "Fixed place_order failed.");
    const { data: fixedOrder } = await admin
      .from("orders")
      .select("discount_code, discount_cents, total_cents")
      .eq("id", fixedOrderId)
      .single();
    assert(fixedOrder?.discount_code === fixedCode.code, "Fixed orders.discount_code mismatch.");
    assert(fixedOrder?.discount_cents === 2500, `Fixed orders.discount_cents mismatch: ${fixedOrder?.discount_cents}.`);
    assert(fixedOrder?.total_cents === 19900, `Fixed orders.total_cents mismatch: ${fixedOrder?.total_cents}.`);
    const { data: fixedRedemptions } = await admin.from("discount_redemptions").select("id").eq("order_id", fixedOrderId);
    assert((fixedRedemptions ?? []).length === 1, "Fixed redemption row missing.");
    const { data: fixedUsed } = await admin.from("discount_codes").select("used_count").eq("id", fixedCode.id).single();
    assert(fixedUsed?.used_count === 1, `Fixed used_count should be 1, saw ${fixedUsed?.used_count}.`);

    // --- Rejection matrix (quote_amounts + place_order) ------------------------
    quoteMustFail(bagSubtotal, `UNKNOWN${discountStamp}`, "not valid");
    {
      const { error } = await placeDiscountOrder("unknown", `UNKNOWN${discountStamp}`);
      assert(error, "place_order should reject unknown code.");
      assert(String(error.message).toLowerCase().includes("not valid"), `Unknown code message: ${error.message}`);
    }

    const inactiveCode = await insertDiscountCode({
      code: `OFF${discountStamp}`,
      discount_type: "percent",
      discount_value: 10,
      active: false,
    });
    quoteMustFail(bagSubtotal, inactiveCode.code, "not active");
    {
      const { error } = await placeDiscountOrder("inactive", inactiveCode.code);
      assert(error, "place_order should reject inactive code.");
      assert(String(error.message).toLowerCase().includes("not active"), `Inactive message: ${error.message}`);
    }

    const expiredCode = await insertDiscountCode({
      code: `EXP${discountStamp}`,
      discount_type: "percent",
      discount_value: 10,
      active: true,
      starts_at: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(Date.now() - 60 * 1000).toISOString(),
    });
    quoteMustFail(bagSubtotal, expiredCode.code, "expired");
    {
      const { error } = await placeDiscountOrder("expired", expiredCode.code);
      assert(error, "place_order should reject expired code.");
      assert(String(error.message).toLowerCase().includes("expired"), `Expired message: ${error.message}`);
    }

    const futureCode = await insertDiscountCode({
      code: `FUT${discountStamp}`,
      discount_type: "percent",
      discount_value: 10,
      active: true,
      starts_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    });
    quoteMustFail(bagSubtotal, futureCode.code, "not valid yet");
    {
      const { error } = await placeDiscountOrder("future", futureCode.code);
      assert(error, "place_order should reject not-yet-active code.");
      assert(String(error.message).toLowerCase().includes("not valid yet"), `Future message: ${error.message}`);
    }

    const exhaustedCode = await insertDiscountCode({
      code: `MAX${discountStamp}`,
      discount_type: "fixed",
      discount_value: 100,
      active: true,
      max_uses: 1,
      used_count: 1,
    });
    quoteMustFail(bagSubtotal, exhaustedCode.code, "fully used");
    {
      const { error } = await placeDiscountOrder("exhausted", exhaustedCode.code);
      assert(error, "place_order should reject exhausted code.");
      assert(String(error.message).toLowerCase().includes("fully used"), `Exhausted message: ${error.message}`);
    }

    const minSubtotalCode = await insertDiscountCode({
      code: `MIN${discountStamp}`,
      discount_type: "fixed",
      discount_value: 100,
      active: true,
      min_subtotal_paise: 50000,
    });
    quoteMustFail(bagSubtotal, minSubtotalCode.code, "higher subtotal");
    {
      const { error } = await placeDiscountOrder("minsub", minSubtotalCode.code);
      assert(error, "place_order should reject below min_subtotal_paise.");
      assert(String(error.message).toLowerCase().includes("higher subtotal"), `Min subtotal message: ${error.message}`);
    }

    // per_user_limit: first redemption succeeds; later quote/place for this customer reject.
    const perUserCode = await insertDiscountCode({
      code: `PUL${discountStamp}`,
      discount_type: "fixed",
      discount_value: 100,
      active: true,
      per_user_limit: 1,
    });
    const perUserQuoteBefore = await quoteViaSql(
      bagSubtotal,
      perUserCode.code,
      discountBuyerUserId,
      discountBuyerEmail,
    );
    assert(perUserQuoteBefore.discount_cents === 100, `per_user first quote discount should be 100, saw ${perUserQuoteBefore.discount_cents}.`);
    const { data: perUserOrderId, error: perUserOrderError } = await placeDiscountOrder("peruser1", perUserCode.code);
    assert(!perUserOrderError && perUserOrderId, perUserOrderError?.message ?? "First per_user_limit order failed.");
    pgMustFail(
      `SELECT * FROM public.quote_amounts(${bagSubtotal}, '${perUserCode.code}', '${discountBuyerUserId}'::uuid, '${discountBuyerEmail}')`,
      "limit for this customer",
    );
    {
      const { error } = await placeDiscountOrder("peruser2", perUserCode.code);
      assert(error, "place_order should reject per_user_limit reuse.");
      assert(
        String(error.message).toLowerCase().includes("limit for this customer"),
        `Per-user limit message: ${error.message}`,
      );
    }
    const { data: perUserUsed } = await admin.from("discount_codes").select("used_count").eq("id", perUserCode.id).single();
    assert(perUserUsed?.used_count === 1, `per_user_limit reuse must not increment used_count, saw ${perUserUsed?.used_count}.`);

    // Pre-discount total >= 19900 but post-discount total < 19900 must reject.
    const floorCode = await insertDiscountCode({
      code: `FLR${discountStamp}`,
      discount_type: "fixed",
      discount_value: 3000,
      active: true,
    });
    quoteMustFail(bagSubtotal, floorCode.code, "below the minimum");
    {
      const { error } = await placeDiscountOrder("floor", floorCode.code);
      assert(error, "place_order should reject post-discount total below ₹199.");
      assert(
        String(error.message).toLowerCase().includes("below the minimum"),
        `Floor message: ${error.message}`,
      );
    }

    // Single-code / no stacking: comma-separated codes are not a valid normalized code.
    quoteMustFail(bagSubtotal, `PCT${discountStamp},FIX${discountStamp}`, "not valid");
    {
      const { error } = await placeDiscountOrder("stack", `PCT${discountStamp},FIX${discountStamp}`);
      assert(error, "place_order should reject stacked/comma-separated codes.");
      assert(String(error.message).toLowerCase().includes("not valid"), `Stack message: ${error.message}`);
    }

    // --- Idempotency: same key + code must not double-increment used_count ----
    const idemCode = await insertDiscountCode({
      code: `IDM${discountStamp}`,
      discount_type: "percent",
      discount_value: 5,
      active: true,
    });
    const idemKey = `p3-3e3-idem-${discountStamp}`;
    await admin.from("order_attempts").delete().eq("user_id", discountBuyerUserId);
    await admin.from("products").update({ stock: startingStock + 50 }).eq("id", productId);
    await discountBuyer.from("cart_items").delete().eq("cart_id", discountCart.id);
    await discountBuyer.from("cart_items").insert({
      cart_id: discountCart.id,
      product_id: productId,
      quantity: 7,
    });
    const { data: idemFirst, error: idemFirstError } = await discountBuyer.rpc("place_order", {
      ...discountAddress,
      p_phone: "9000000088",
      p_idempotency_key: idemKey,
      p_discount_code: idemCode.code,
    });
    assert(!idemFirstError && idemFirst, idemFirstError?.message ?? "Idempotent discount place_order failed.");

    await discountBuyer.from("cart_items").insert({
      cart_id: discountCart.id,
      product_id: productId,
      quantity: 7,
    });
    const { data: idemRetry, error: idemRetryError } = await discountBuyer.rpc("place_order", {
      ...discountAddress,
      p_phone: "9000000088",
      p_idempotency_key: idemKey,
      p_discount_code: idemCode.code,
    });
    assert(!idemRetryError && idemRetry, idemRetryError?.message ?? "Idempotent discount retry failed.");
    assert(idemRetry === idemFirst, `Idempotent retry should return same order, got ${idemRetry} vs ${idemFirst}.`);

    const { data: idemUsed } = await admin.from("discount_codes").select("used_count").eq("id", idemCode.id).single();
    assert(idemUsed?.used_count === 1, `Idempotent retry must not double used_count, saw ${idemUsed?.used_count}.`);
    const { data: idemRedemptions } = await admin.from("discount_redemptions").select("id").eq("order_id", idemFirst);
    assert((idemRedemptions ?? []).length === 1, `Idempotent retry must keep one redemption, saw ${(idemRedemptions ?? []).length}.`);

    // --- Forge & SQL-total invariant ------------------------------------------
    const forgeCode = await insertDiscountCode({
      code: `FRG${discountStamp}`,
      discount_type: "fixed",
      discount_value: 1000,
      active: true,
    });
    const forgeQuote = await quoteViaSql(bagSubtotal, forgeCode.code, discountBuyerUserId, discountBuyerEmail);
    const { data: forgeOrderId, error: forgeOrderError } = await placeDiscountOrder("forge", forgeCode.code);
    assert(!forgeOrderError && forgeOrderId, forgeOrderError?.message ?? "Forge-path place_order failed.");
    const { data: forgeOrderBefore } = await admin
      .from("orders")
      .select("discount_cents, total_cents")
      .eq("id", forgeOrderId)
      .single();
    assert(forgeOrderBefore?.total_cents === forgeQuote.total_cents, "Forge order total must match quote_amounts.");
    assert(forgeOrderBefore?.discount_cents === forgeQuote.discount_cents, "Forge order discount must match quote_amounts.");

    // Authenticated customers cannot UPDATE orders (grants revoked) — forge fails closed.
    const forgeUpdate = await discountBuyer
      .from("orders")
      .update({ discount_cents: 1, total_cents: 100 })
      .eq("id", forgeOrderId);
    assert(forgeUpdate.error, "Customer must not UPDATE orders.discount_cents / total_cents.");
    const { data: forgeOrderAfter } = await admin
      .from("orders")
      .select("discount_cents, total_cents")
      .eq("id", forgeOrderId)
      .single();
    assert(
      forgeOrderAfter?.discount_cents === forgeOrderBefore.discount_cents &&
        forgeOrderAfter?.total_cents === forgeOrderBefore.total_cents,
      "Client forge must leave orders.discount_cents and orders.total_cents unchanged.",
    );
    // Razorpay charges orders.total_cents — assert SQL total is the chargeable amount.
    assert(
      forgeOrderAfter.total_cents === forgeQuote.total_cents && forgeOrderAfter.total_cents >= 19900,
      `Razorpay charge amount (orders.total_cents=${forgeOrderAfter.total_cents}) must equal quote_amounts total ${forgeQuote.total_cents}.`,
    );
  } finally {
    // Orders CASCADE discount_redemptions; codes use ON DELETE RESTRICT — delete orders first.
    if (discountBuyerUserId) {
      await admin.from("orders").delete().eq("user_id", discountBuyerUserId);
      await admin.from("order_attempts").delete().eq("user_id", discountBuyerUserId);
    }
    if (discountCodesCreated.length > 0) {
      await admin.from("discount_codes").delete().in("id", discountCodesCreated);
    }
    await admin.from("discount_codes").delete().like("code", `%${discountStamp}`);
  }

  // --- Phase 3 Wave 3F PR 3F.3: customer_notes admin-only RLS + body CHECK -----
  // Notes never live on profiles. Anon is REVOKE ALL. Authenticated non-admins
  // (including the note subject) see zero rows. Admin (is_admin()) can CRUD.
  // set_customer_role stays intact (non-admin cannot promote; self-role blocked).
  {
    const noteSubjectId = created[0];
    const noteAdminId = created[1];
    const secondCustomerId = created[2];
    const noteBody = `Internal desk note ${stamp}: call before delivery.`;
    const insertedNoteIds = [];

    function anonCustomerNotesDenied(result, label) {
      const message = String(result.error?.message ?? "");
      const code = String(result.error?.code ?? "");
      assert(result.error, `${label} must fail closed for anon (REVOKE ALL).`);
      assert(
        /permission denied/i.test(message) || code === "42501",
        `${label} expected permission denied / 42501, saw message='${message}' code='${code}'.`,
      );
      assert((result.data ?? []).length === 0, `${label} must return no rows for anon.`);
    }

    const anonSelectNotes = await anonClient.from("customer_notes").select("id").limit(1);
    anonCustomerNotesDenied(anonSelectNotes, "Anon SELECT customer_notes");

    const anonInsertNotes = await anonClient.from("customer_notes").insert({
      customer_id: noteSubjectId,
      author_id: noteAdminId,
      body: "Anonymous customer note must be refused.",
    });
    anonCustomerNotesDenied(anonInsertNotes, "Anon INSERT customer_notes");

    const anonUpdateNotes = await anonClient
      .from("customer_notes")
      .update({ body: "Anon tamper" })
      .eq("customer_id", noteSubjectId)
      .select("id");
    anonCustomerNotesDenied(anonUpdateNotes, "Anon UPDATE customer_notes");

    const anonDeleteNotes = await anonClient
      .from("customer_notes")
      .delete()
      .eq("customer_id", noteSubjectId)
      .select("id");
    anonCustomerNotesDenied(anonDeleteNotes, "Anon DELETE customer_notes");

    // Seed one admin note (service role) so customer SELECT/UPDATE/DELETE probes have a row.
    const { data: seedNote, error: seedNoteError } = await admin
      .from("customer_notes")
      .insert({
        customer_id: noteSubjectId,
        author_id: noteAdminId,
        body: noteBody,
      })
      .select("id, customer_id, body")
      .single();
    assert(!seedNoteError && seedNote?.id, seedNoteError?.message ?? "Service-role seed of customer_notes failed.");
    insertedNoteIds.push(seedNote.id);

    // Subject customer: never sees internal notes about themselves.
    const { data: subjectNotes, error: subjectSelectError } = await buyer
      .from("customer_notes")
      .select("id, body")
      .eq("customer_id", noteSubjectId);
    assert(
      subjectSelectError || (subjectNotes ?? []).length === 0,
      "Note subject (non-admin) can read customer_notes about themselves.",
    );

    const subjectInsert = await buyer.from("customer_notes").insert({
      customer_id: noteSubjectId,
      author_id: noteSubjectId,
      body: "Customer self-note must be refused.",
    });
    assert(subjectInsert.error, "Note subject must not INSERT customer_notes.");

    const subjectUpdate = await buyer
      .from("customer_notes")
      .update({ body: "Tampered by subject." })
      .eq("id", seedNote.id)
      .select("id");
    assert(
      subjectUpdate.error || (subjectUpdate.data ?? []).length === 0,
      "Note subject must not UPDATE customer_notes.",
    );

    const subjectDelete = await buyer.from("customer_notes").delete().eq("id", seedNote.id).select("id");
    assert(
      subjectDelete.error || (subjectDelete.data ?? []).length === 0,
      "Note subject must not DELETE customer_notes.",
    );

    // Second authenticated customer: same deny for SELECT/INSERT/UPDATE/DELETE.
    const { data: strangerNotes, error: strangerSelectError } = await stranger
      .from("customer_notes")
      .select("id")
      .eq("customer_id", noteSubjectId);
    assert(
      strangerSelectError || (strangerNotes ?? []).length === 0,
      "A second customer can read another customer's notes.",
    );

    const strangerInsert = await stranger.from("customer_notes").insert({
      customer_id: noteSubjectId,
      author_id: secondCustomerId,
      body: "Stranger note must be refused.",
    });
    assert(strangerInsert.error, "A second customer must not INSERT customer_notes.");

    const strangerUpdate = await stranger
      .from("customer_notes")
      .update({ body: "Tampered by stranger." })
      .eq("id", seedNote.id)
      .select("id");
    assert(
      strangerUpdate.error || (strangerUpdate.data ?? []).length === 0,
      "A second customer must not UPDATE customer_notes.",
    );

    const strangerDelete = await stranger.from("customer_notes").delete().eq("id", seedNote.id).select("id");
    assert(
      strangerDelete.error || (strangerDelete.data ?? []).length === 0,
      "A second customer must not DELETE customer_notes.",
    );

    const { data: seedStillThere } = await admin
      .from("customer_notes")
      .select("id, body")
      .eq("id", seedNote.id)
      .maybeSingle();
    assert(seedStillThere?.id === seedNote.id && seedStillThere.body === noteBody, "Denied writers mutated the seed note.");

    // Admin authenticated client (is_admin()): INSERT, SELECT, UPDATE, DELETE.
    const adminNoteText = `Admin CRUD note ${stamp}`;
    const { data: adminNote, error: adminNoteInsertError } = await other
      .from("customer_notes")
      .insert({
        customer_id: noteSubjectId,
        author_id: noteAdminId,
        body: adminNoteText,
      })
      .select("id, customer_id, author_id, body")
      .single();
    assert(
      !adminNoteInsertError && adminNote?.id,
      adminNoteInsertError?.message ?? "Admin INSERT customer_notes failed.",
    );
    insertedNoteIds.push(adminNote.id);
    assert(adminNote.customer_id === noteSubjectId, "Admin note stored the wrong customer_id.");
    assert(adminNote.author_id === noteAdminId, "Admin note stored the wrong author_id.");
    assert(adminNote.body === adminNoteText, "Admin note stored the wrong body.");

    const { data: adminSelectedNotes, error: adminSelectError } = await other
      .from("customer_notes")
      .select("id, body")
      .eq("customer_id", noteSubjectId);
    assert(!adminSelectError, adminSelectError?.message ?? "Admin SELECT customer_notes failed.");
    assert(
      (adminSelectedNotes ?? []).some((row) => row.id === adminNote.id),
      "Admin could not SELECT the note just inserted.",
    );

    const updatedBody = `${adminNoteText} (updated)`;
    const { data: adminUpdated, error: adminUpdateError } = await other
      .from("customer_notes")
      .update({ body: updatedBody })
      .eq("id", adminNote.id)
      .select("id, body")
      .single();
    assert(!adminUpdateError && adminUpdated?.body === updatedBody, adminUpdateError?.message ?? "Admin UPDATE customer_notes failed.");

    const { error: adminDeleteError } = await other.from("customer_notes").delete().eq("id", adminNote.id);
    assert(!adminDeleteError, adminDeleteError?.message ?? "Admin DELETE customer_notes failed.");
    const { data: adminDeletedGone } = await admin
      .from("customer_notes")
      .select("id")
      .eq("id", adminNote.id)
      .maybeSingle();
    assert(!adminDeletedGone, "Admin DELETE left the customer_notes row in place.");
    insertedNoteIds.splice(insertedNoteIds.indexOf(adminNote.id), 1);

    // body CHECK: char_length(btrim(body)) between 1 and 2000.
    const whitespaceOnly = await other.from("customer_notes").insert({
      customer_id: noteSubjectId,
      author_id: noteAdminId,
      body: "   ",
    });
    assert(whitespaceOnly.error, "Whitespace-only customer_notes.body must violate CHECK.");
    assert(
      /check|23514/i.test(String(whitespaceOnly.error.message ?? "") + String(whitespaceOnly.error.code ?? "")),
      `Whitespace-only body error unexpected: ${whitespaceOnly.error.message}`,
    );

    const tooLong = await other.from("customer_notes").insert({
      customer_id: noteSubjectId,
      author_id: noteAdminId,
      body: "x".repeat(2001),
    });
    assert(tooLong.error, "2001-char customer_notes.body must violate CHECK.");
    assert(
      /check|23514/i.test(String(tooLong.error.message ?? "") + String(tooLong.error.code ?? "")),
      `2001-char body error unexpected: ${tooLong.error.message}`,
    );

    // set_customer_role remains intact after customer_notes landed.
    const { error: notesSelfRoleError } = await other.rpc("set_customer_role", {
      p_user: noteAdminId,
      p_role: "customer",
    });
    assert(notesSelfRoleError, "Admin must still not change their own role after customer_notes.");
    assert(
      String(notesSelfRoleError.message).includes("own role"),
      `Self-role message unexpected after customer_notes: ${notesSelfRoleError.message}`,
    );

    const { error: notesNonAdminRoleError } = await buyer.rpc("set_customer_role", {
      p_user: secondCustomerId,
      p_role: "admin",
    });
    assert(notesNonAdminRoleError, "Non-admin must still not call set_customer_role after customer_notes.");
    assert(
      String(notesNonAdminRoleError.message).includes("administrator") ||
        String(notesNonAdminRoleError.message).toLowerCase().includes("permission"),
      `Non-admin role message unexpected after customer_notes: ${notesNonAdminRoleError.message}`,
    );

    const { data: secondRoleAfter } = await admin.from("profiles").select("role").eq("id", secondCustomerId).single();
    assert(secondRoleAfter?.role === "customer", "Non-admin promote via set_customer_role must leave role as customer.");

    // Tidy fixture notes (CASCADE on profile delete also covers these; explicit cleanup keeps state clean).
    if (insertedNoteIds.length > 0) {
      await admin.from("customer_notes").delete().in("id", insertedNoteIds);
    }
    await admin.from("customer_notes").delete().eq("customer_id", noteSubjectId);
    await admin.from("customer_notes").delete().like("body", `%${stamp}%`);
  }

  // --- Phase 3 PR 3G.2: live Postgres catalog audit + consolidated negative RLS ---
  // Mirrors lib/rls-audit.ts CATALOG_AUDIT_EXPECTATIONS + PHASE DEFINER / Phase 3 matrix.
  // Uses fresh fixture users so order/inquiry rate limits never flake.
  {
    const phase3Tables = [
      "order_refund_notes",
      "email_outbox",
      "customer_addresses",
      "wishlist_items",
      "return_requests",
      "inquiries",
      "inquiry_attempts",
      "stock_ledger",
      "discount_codes",
      "discount_redemptions",
      "customer_notes",
    ];
    // Tables that REVOKE ALL FROM anon — PostgREST returns permission denied / 42501 (not empty RLS).
    const anonRevokeAllTables = new Set([
      "order_refund_notes",
      "email_outbox",
      "customer_addresses",
      "wishlist_items",
      "return_requests",
      "inquiries",
      "inquiry_attempts",
      "stock_ledger",
      "discount_codes",
      "discount_redemptions",
      "customer_notes",
    ]);
    // Admin-only tables: signed-in non-admin must not read/write (empty RLS or privilege deny).
    const adminOnlyTables = [
      "order_refund_notes",
      "email_outbox",
      "inquiries",
      "inquiry_attempts",
      "stock_ledger",
      "discount_codes",
      "discount_redemptions",
      "customer_notes",
    ];
    const tenantTables = ["customer_addresses", "wishlist_items", "return_requests"];
    const adminOnlyRpcs = [
      { name: "mark_order_returned", args: { p_order: "00000000-0000-4000-8000-000000000001" } },
      {
        name: "approve_return_request",
        args: { p_request_id: "00000000-0000-4000-8000-000000000001", p_admin_note: "nope" },
      },
      {
        name: "reject_return_request",
        args: { p_request_id: "00000000-0000-4000-8000-000000000001", p_admin_note: "nope" },
      },
      {
        name: "complete_return_request",
        args: { p_request_id: "00000000-0000-4000-8000-000000000001", p_admin_note: "nope" },
      },
      {
        name: "admin_adjust_product_stock",
        args: {
          p_product_id: productId,
          p_new_stock: 0,
          p_reason: "adjust",
        },
      },
      { name: "claim_email_outbox", args: { p_batch_size: 1 } },
      {
        name: "enqueue_email_outbox",
        args: {
          p_template: "order-confirmation",
          p_to_email: "rls-audit@earthhitta.test",
          p_idempotency_key: `rls-audit-enqueue-${stamp}`,
          p_order_id: null,
          p_payload: {},
        },
      },
    ];

    function assertPermissionDenied(result, label) {
      const message = String(result.error?.message ?? "");
      const code = String(result.error?.code ?? "");
      assert(result.error, `${label} must fail closed.`);
      assert(
        /permission denied/i.test(message) || code === "42501",
        `${label} expected permission denied / 42501, saw message='${message}' code='${code}'.`,
      );
      assert((result.data ?? []).length === 0, `${label} must return no rows.`);
    }

    function assertDeniedOrEmpty(result, label) {
      assert(
        result.error || (result.data ?? []).length === 0,
        `${label} must deny or return zero rows.`,
      );
    }

    // Catalog: every public base table has RLS enabled.
    const tablesWithoutRls = pgScalar(`
      SELECT coalesce(string_agg(c.relname, ',' ORDER BY c.relname), '')
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND c.relrowsecurity IS NOT TRUE
    `);
    assert(
      tablesWithoutRls === "",
      `Every public base table must enable RLS; without RLS: ${tablesWithoutRls || "(none)"}.`,
    );
    const publicTableCount = Number(
      pgScalar(`
        SELECT count(*)::text
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
      `),
    );
    assert(publicTableCount > 0, "Expected at least one public base table.");
    assert(
      Number(
        pgScalar(`
          SELECT count(*)::text
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity IS TRUE
        `),
      ) === publicTableCount,
      "public table count with RLS must equal total public base tables.",
    );

    // Catalog: every public SECURITY DEFINER pins search_path and PUBLIC lacks EXECUTE.
    const definerMissingSearchPath = pgScalar(`
      SELECT coalesce(string_agg(p.proname, ',' ORDER BY p.proname), '')
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.prosecdef IS TRUE
        AND coalesce(array_to_string(p.proconfig, ','), '') NOT LIKE '%search_path=%'
    `);
    assert(
      definerMissingSearchPath === "",
      `SECURITY DEFINER functions missing pinned search_path: ${definerMissingSearchPath || "(none)"}.`,
    );

    const definerPublicExecute = pgScalar(`
      SELECT coalesce(string_agg(p.proname, ',' ORDER BY p.proname), '')
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.prosecdef IS TRUE
        AND has_function_privilege('public', p.oid, 'EXECUTE')
    `);
    assert(
      definerPublicExecute === "",
      `SECURITY DEFINER functions still executable by PUBLIC: ${definerPublicExecute || "(none)"}.`,
    );

    // Catalog: zero unintended overloads in public.
    const overloadNames = pgScalar(`
      SELECT coalesce(string_agg(proname, ',' ORDER BY proname), '')
      FROM (
        SELECT p.proname
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
        GROUP BY p.proname
        HAVING count(*) > 1
      ) overloads
    `);
    assert(
      overloadNames === "",
      `Unintended public function overloads: ${overloadNames || "(none)"}.`,
    );

    // 3G.2 hardening: set_return_requests_updated_at() EXECUTE revoked (match via regprocedure oid).
    const returnUpdatedAtOid = pgScalar(`
      SELECT 'public.set_return_requests_updated_at()'::regprocedure::oid::text
    `);
    assert(returnUpdatedAtOid && /^\d+$/.test(returnUpdatedAtOid), "set_return_requests_updated_at() must resolve.");
    for (const role of ["public", "anon", "authenticated"]) {
      const mayExec = pgScalar(`
        SELECT has_function_privilege('${role}', ${returnUpdatedAtOid}::oid, 'EXECUTE')::text
      `);
      assert(
        mayExec === "f" || mayExec === "false",
        `${role} must not EXECUTE set_return_requests_updated_at(), saw '${mayExec}'.`,
      );
    }

    // Fresh fixture users for consolidated negative RLS (avoid rate-limit flakes).
    const auditStamp = `${stamp}-3g2`;
    const auditAEmail = `rls.a.${auditStamp}@earthhitta.test`;
    const auditBEmail = `rls.b.${auditStamp}@earthhitta.test`;
    const auditPassword = "ritual-test-pass";
    const auditCreated = [];

    try {
      for (const email of [auditAEmail, auditBEmail]) {
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password: auditPassword,
          email_confirm: true,
          user_metadata: { full_name: email.startsWith("rls.a") ? "RLS Audit A" : "RLS Audit B" },
        });
        assert(!error && data.user, error?.message ?? `Could not create ${email}.`);
        auditCreated.push(data.user.id);
        created.push(data.user.id);
      }

      const auditAnon = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      const auditA = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      const auditB = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      const auditASignIn = await auditA.auth.signInWithPassword({ email: auditAEmail, password: auditPassword });
      const auditBSignIn = await auditB.auth.signInWithPassword({ email: auditBEmail, password: auditPassword });
      assert(!auditASignIn.error && !auditBSignIn.error, "RLS audit fixture accounts could not sign in.");
      const auditAId = auditCreated[0];
      const auditBId = auditCreated[1];

      // Anon cannot read/write Phase 3 private / admin tables.
      for (const table of phase3Tables) {
        const selectResult = await auditAnon.from(table).select("id").limit(1);
        if (anonRevokeAllTables.has(table)) {
          assertPermissionDenied(selectResult, `Anon SELECT ${table}`);
        } else {
          assertDeniedOrEmpty(selectResult, `Anon SELECT ${table}`);
        }

        const insertPayload =
          table === "customer_addresses"
            ? {
                user_id: auditAId,
                label: "Anon",
                full_name: "Anon Probe",
                line1: "1 Anon St",
                city: "Kochi",
                region: "Kerala",
                postal_code: "682001",
                country: "India",
                phone: "9000000091",
              }
            : table === "wishlist_items"
              ? { user_id: auditAId, product_id: productId }
              : table === "return_requests"
                ? {
                    user_id: auditAId,
                    order_id: "00000000-0000-4000-8000-000000000001",
                    reason: "Anon probe reason",
                  }
                : table === "order_refund_notes"
                  ? {
                      order_id: "00000000-0000-4000-8000-000000000001",
                      amount_paise: 100,
                      note: "Anon refund probe",
                    }
                  : table === "email_outbox"
                    ? {
                        template: "order-confirmation",
                        to_email: "anon@earthhitta.test",
                        idempotency_key: `rls-audit-anon-${auditStamp}`,
                        payload: {},
                      }
                    : table === "inquiries"
                      ? {
                          name: "Anon",
                          email: `anon.${auditStamp}@earthhitta.test`,
                          message: "Anon direct insert must fail.",
                        }
                      : table === "inquiry_attempts"
                        ? { rate_key: `anon-${auditStamp}` }
                        : table === "stock_ledger"
                          ? {
                              product_id: productId,
                              delta: -1,
                              reason: "adjust",
                              actor: "anon",
                            }
                          : table === "discount_codes"
                            ? {
                                code: `ANON${String(auditStamp).replace(/[^A-Z0-9]/gi, "").slice(0, 12)}`,
                                discount_type: "percent",
                                discount_value: 5,
                                active: true,
                              }
                            : table === "discount_redemptions"
                              ? {
                                  discount_code_id: "00000000-0000-4000-8000-000000000001",
                                  order_id: "00000000-0000-4000-8000-000000000001",
                                  user_id: auditAId,
                                  customer_email: "anon@earthhitta.test",
                                  discount_cents: 100,
                                }
                              : table === "customer_notes"
                                ? {
                                    customer_id: auditAId,
                                    author_id: auditAId,
                                    body: "Anon customer note must fail.",
                                  }
                                : { id: "00000000-0000-4000-8000-000000000001" };

        const insertResult = await auditAnon.from(table).insert(insertPayload).select("id");
        if (anonRevokeAllTables.has(table)) {
          assertPermissionDenied(insertResult, `Anon INSERT ${table}`);
        } else {
          assert(insertResult.error, `Anon INSERT ${table} must fail.`);
          assert((insertResult.data ?? []).length === 0, `Anon INSERT ${table} must return no rows.`);
        }

        const anonUpdatePayload =
          table === "customer_addresses"
            ? { line1: "Anon tamper" }
            : table === "wishlist_items"
              ? { product_id: productId }
              : table === "return_requests"
                ? { reason: "Anon tamper reason" }
                : table === "order_refund_notes"
                  ? { note: "Anon tamper" }
                  : table === "email_outbox"
                    ? { status: "failed" }
                    : table === "inquiries"
                      ? { status: "resolved", resolved_at: new Date().toISOString() }
                      : table === "inquiry_attempts"
                        ? { rate_key: `anon-tamper-${auditStamp}` }
                        : table === "stock_ledger"
                          ? { delta: -2 }
                          : table === "discount_codes"
                            ? { active: false }
                            : table === "discount_redemptions"
                              ? { discount_cents: 1 }
                              : table === "customer_notes"
                                ? { body: "Anon tamper note" }
                                : { note: "Anon tamper" };
        const updateResult = await auditAnon
          .from(table)
          .update(anonUpdatePayload)
          .eq("id", "00000000-0000-4000-8000-000000000001")
          .select("id");
        if (anonRevokeAllTables.has(table)) {
          assertPermissionDenied(updateResult, `Anon UPDATE ${table}`);
        } else {
          assertDeniedOrEmpty(updateResult, `Anon UPDATE ${table}`);
        }

        const deleteResult = await auditAnon.from(table).delete().eq("id", "00000000-0000-4000-8000-000000000001").select("id");
        if (anonRevokeAllTables.has(table)) {
          assertPermissionDenied(deleteResult, `Anon DELETE ${table}`);
        } else {
          assertDeniedOrEmpty(deleteResult, `Anon DELETE ${table}`);
        }
      }

      // Non-admin customer cannot read/write admin-only tables.
      for (const table of adminOnlyTables) {
        const selectResult = await auditA.from(table).select("id").limit(1);
        if (table === "inquiry_attempts" || table === "discount_codes" || table === "discount_redemptions") {
          // inquiry_attempts revokes ALL from authenticated; discount_* grant SELECT but RLS empties.
          // Prefer empty-or-error so either posture stays fail-closed.
          assertDeniedOrEmpty(selectResult, `Non-admin SELECT ${table}`);
        } else {
          assertDeniedOrEmpty(selectResult, `Non-admin SELECT ${table}`);
        }

        const customerInsertPayload =
          table === "order_refund_notes"
            ? {
                order_id: "00000000-0000-4000-8000-000000000001",
                amount_paise: 100,
                note: "Customer refund probe",
                created_by: auditAId,
              }
            : table === "email_outbox"
              ? {
                  template: "order-confirmation",
                  to_email: auditAEmail,
                  idempotency_key: `rls-audit-cust-${auditStamp}`,
                  payload: {},
                }
              : table === "inquiries"
                ? {
                    name: "Customer",
                    email: auditAEmail,
                    message: "Direct inquiry insert must fail.",
                  }
                : table === "inquiry_attempts"
                  ? { rate_key: `cust-${auditStamp}` }
                  : table === "stock_ledger"
                    ? {
                        product_id: productId,
                        delta: -1,
                        reason: "adjust",
                        actor: auditAId,
                      }
                    : table === "discount_codes"
                      ? {
                          code: `CUST${String(auditStamp).replace(/[^A-Z0-9]/gi, "").slice(0, 12)}`,
                          discount_type: "percent",
                          discount_value: 5,
                          active: true,
                        }
                      : table === "discount_redemptions"
                        ? {
                            discount_code_id: "00000000-0000-4000-8000-000000000001",
                            order_id: "00000000-0000-4000-8000-000000000001",
                            user_id: auditAId,
                            customer_email: auditAEmail,
                            discount_cents: 100,
                          }
                        : {
                            customer_id: auditAId,
                            author_id: auditAId,
                            body: "Customer note must fail.",
                          };
        const insertResult = await auditA.from(table).insert(customerInsertPayload).select("id");
        assert(insertResult.error || (insertResult.data ?? []).length === 0, `Non-admin INSERT ${table} must fail closed.`);

        const updatePayload =
          table === "customer_notes"
            ? { body: "tamper" }
            : table === "discount_codes"
              ? { active: false }
              : table === "discount_redemptions"
                ? { discount_cents: 1 }
                : table === "inquiries"
                  ? { status: "resolved", resolved_at: new Date().toISOString() }
                  : table === "inquiry_attempts"
                    ? { rate_key: `cust-tamper-${auditStamp}` }
                    : table === "email_outbox"
                      ? { status: "failed" }
                      : table === "order_refund_notes"
                        ? { note: "tamper" }
                        : table === "stock_ledger"
                          ? { delta: -2 }
                          : { note: "tamper" };
        const updateResult = await auditA
          .from(table)
          .update(updatePayload)
          .eq("id", "00000000-0000-4000-8000-000000000001")
          .select("id");
        assertDeniedOrEmpty(updateResult, `Non-admin UPDATE ${table}`);

        const deleteResult = await auditA
          .from(table)
          .delete()
          .eq("id", "00000000-0000-4000-8000-000000000001")
          .select("id");
        assertDeniedOrEmpty(deleteResult, `Non-admin DELETE ${table}`);
      }

      // Non-admin cannot execute admin-only / service-role SECURITY DEFINER RPCs.
      for (const rpc of adminOnlyRpcs) {
        const result = await auditA.rpc(rpc.name, rpc.args);
        assert(result.error, `Non-admin must not execute ${rpc.name}.`);
        assert(
          /permission denied|not granted|403|42501|administrator|insufficient_privilege|not authenticated|P0001/i.test(
            String(result.error.message ?? "") + String(result.error.code ?? ""),
          ),
          `Non-admin ${rpc.name} error unexpected: ${result.error.message}`,
        );
      }

      // Cross-tenant: Customer A cannot read/update/delete Customer B's rows on tenant tables.
      const { data: addressB, error: addressBError } = await auditB
        .from("customer_addresses")
        .insert({
          user_id: auditBId,
          label: "Home",
          full_name: "RLS Audit B",
          line1: "22 Tenant Lane",
          city: "Kochi",
          region: "Kerala",
          postal_code: "682001",
          country: "India",
          phone: "9000000092",
        })
        .select("id")
        .single();
      assert(!addressBError && addressB?.id, addressBError?.message ?? "Could not seed customer_addresses for B.");

      const { data: wishlistB, error: wishlistBError } = await auditB
        .from("wishlist_items")
        .insert({ user_id: auditBId, product_id: productId })
        .select("id")
        .single();
      assert(!wishlistBError && wishlistB?.id, wishlistBError?.message ?? "Could not seed wishlist_items for B.");

      // return_requests INSERT requires eligibility for customers; seed order + row via service role.
      const { data: returnOrder, error: returnOrderError } = await admin
        .from("orders")
        .insert({
          user_id: auditBId,
          status: "fulfilled",
          payment_status: "paid",
          email: auditBEmail,
          full_name: "RLS Audit B",
          line1: "22 Tenant Lane",
          city: "Kochi",
          region: "Kerala",
          postal_code: "682001",
          country: "India",
          phone: "9000000092",
          subtotal_cents: 22400,
          shipping_cents: 0,
          tax_cents: 0,
          total_cents: 22400,
          idempotency_key: `rls-audit-return-${auditStamp}`,
        })
        .select("id")
        .single();
      assert(!returnOrderError && returnOrder?.id, returnOrderError?.message ?? "Could not seed return_requests order for B.");
      const { data: returnB, error: returnBError } = await admin
        .from("return_requests")
        .insert({
          user_id: auditBId,
          order_id: returnOrder.id,
          reason: "Cross-tenant probe seed",
          status: "open",
          admin_note: null,
          resolved_at: null,
        })
        .select("id")
        .single();
      assert(!returnBError && returnB?.id, returnBError?.message ?? "Could not seed return_requests for B.");

      const tenantSeeds = {
        customer_addresses: addressB.id,
        wishlist_items: wishlistB.id,
        return_requests: returnB.id,
      };

      for (const table of tenantTables) {
        const rowId = tenantSeeds[table];
        const { data: foreignRows, error: foreignSelectError } = await auditA.from(table).select("id").eq("id", rowId);
        assert(
          foreignSelectError || (foreignRows ?? []).length === 0,
          `Customer A can read Customer B's ${table}.`,
        );

        const foreignUpdate = await auditA
          .from(table)
          .update(
            table === "customer_addresses"
              ? { line1: "Hacked Lane" }
              : table === "return_requests"
                ? { reason: "Hacked reason" }
                : { product_id: productId },
          )
          .eq("id", rowId)
          .select("id");
        assert(
          foreignUpdate.error || (foreignUpdate.data ?? []).length === 0,
          `Customer A can update Customer B's ${table}.`,
        );

        const foreignDelete = await auditA.from(table).delete().eq("id", rowId).select("id");
        assert(
          foreignDelete.error || (foreignDelete.data ?? []).length === 0,
          `Customer A can delete Customer B's ${table}.`,
        );

        const { data: stillThere } = await admin.from(table).select("id").eq("id", rowId).maybeSingle();
        assert(stillThere?.id === rowId, `Cross-tenant probe removed Customer B's ${table} row.`);
      }
    } finally {
      if (auditCreated.length > 0) {
        await admin.from("return_requests").delete().in("user_id", auditCreated);
        await admin.from("wishlist_items").delete().in("user_id", auditCreated);
        await admin.from("customer_addresses").delete().in("user_id", auditCreated);
        await admin.from("orders").delete().in("user_id", auditCreated);
        await admin.from("order_attempts").delete().in("user_id", auditCreated);
        await admin.from("customer_notes").delete().in("customer_id", auditCreated);
      }
      await admin.from("discount_codes").delete().like("code", `%${auditStamp}%`);
      await admin.from("email_outbox").delete().like("idempotency_key", `rls-audit-%${auditStamp}%`);
      await admin.from("inquiries").delete().like("email", `%${auditStamp}@earthhitta.test`);
    }
  }

  // v2.0.3 #176 follow-up (test monitor): profiles / orders / product_reviews SELECT
  // policies include `or is_admin()`, so an admin JWT without an app-level user-id
  // filter sees other customers' account rows. Document that leak, then prove the
  // own-id filter returns only the admin's rows (the *FromSession helpers must keep
  // that filter — cookie getSession() id, never service role).
  // Mutates shared state: desk-admin cart, order_attempts, a paid admin order +
  // review + return, and product stock reserved by that order. Keep this last
  // before demotion. Later blocks must not assume the desk admin has no
  // orders/reviews or the pre-block stock.
  {
    const deskAdminId = created[1];
    const customerId = created[0];

    // --- Documented: unfiltered admin RLS also returns the customer's rows -----
    const { data: unfilteredProfiles, error: unfilteredProfilesError } = await other
      .from("profiles")
      .select("id, role");
    assert(!unfilteredProfilesError, unfilteredProfilesError?.message ?? "Admin could not select profiles.");
    assert(
      (unfilteredProfiles ?? []).some((row) => row.id === customerId),
      "Documented assertion: without a user-id filter, admin RLS returns the customer's profile too.",
    );
    assert(
      (unfilteredProfiles ?? []).some((row) => row.id === deskAdminId),
      "Admin should still see their own profile under RLS.",
    );

    const { data: unfilteredOrders, error: unfilteredOrdersError } = await other
      .from("orders")
      .select("id, user_id");
    assert(!unfilteredOrdersError, unfilteredOrdersError?.message ?? "Admin could not select orders.");
    assert(
      (unfilteredOrders ?? []).some((row) => row.user_id === customerId),
      "Documented assertion: without a user-id filter, admin RLS returns the customer's orders too.",
    );

    // Seed the admin's own paid order + review so filtered selects have a positive case.
    const { data: adminCartRow, error: adminCartError } = await other
      .from("carts")
      .select("id")
      .eq("user_id", deskAdminId)
      .maybeSingle();
    assert(!adminCartError && adminCartRow?.id, adminCartError?.message ?? "Desk admin cart missing.");
    await other.from("cart_items").delete().eq("cart_id", adminCartRow.id);
    const { data: adminBagProduct, error: adminBagProductError } = await admin
      .from("products")
      .select("price_cents, stock")
      .eq("id", productId)
      .single();
    assert(!adminBagProductError && adminBagProduct, adminBagProductError?.message ?? "Desk admin bag product missing.");
    const { data: adminBagSettings, error: adminBagSettingsError } = await admin
      .from("store_settings")
      .select("minimum_order_cents")
      .maybeSingle();
    assert(!adminBagSettingsError, adminBagSettingsError?.message ?? "Could not read minimum_order_cents.");
    const adminMinCents = adminBagSettings?.minimum_order_cents ?? 19900;
    const adminBagQty = Math.max(1, Math.ceil(adminMinCents / adminBagProduct.price_cents));
    if (adminBagProduct.stock < adminBagQty) {
      const { error: adminBagStockError } = await admin
        .from("products")
        .update({ stock: adminBagQty })
        .eq("id", productId);
      assert(!adminBagStockError, adminBagStockError?.message ?? "Could not top up stock for the desk admin bag.");
    }
    const adminBagLine = await other.from("cart_items").insert({
      cart_id: adminCartRow.id,
      product_id: productId,
      quantity: adminBagQty,
    });
    assert(!adminBagLine.error, adminBagLine.error?.message ?? "Could not fill the desk admin bag.");
    await admin.from("order_attempts").delete().eq("user_id", deskAdminId);
    const { data: adminOwnOrderId, error: adminOwnOrderError } = await other.rpc("place_order", {
      ...address,
      p_phone: "9000000099",
      p_idempotency_key: `admin-own-account-${stamp}`,
    });
    assert(
      !adminOwnOrderError && adminOwnOrderId,
      adminOwnOrderError?.message ?? "Desk admin could not place their own account order.",
    );
    const { error: adminPayError } = await admin
      .from("orders")
      .update({ payment_status: "paid" })
      .eq("id", adminOwnOrderId);
    assert(!adminPayError, adminPayError?.message ?? "Could not mark the desk admin order paid.");

    const { data: adminReviewId, error: adminReviewError } = await other.rpc("submit_review", {
      p_product: productId,
      p_rating: 5,
      p_body: "Desk admin own-account review for FromSession filter coverage.",
      p_location: "Kochi",
    });
    assert(
      !adminReviewError && adminReviewId,
      adminReviewError?.message ?? "Desk admin could not submit their own review.",
    );

    // Customer already has packOrderId; ensure a customer review exists for the leak doc.
    // (May already exist from earlier review fixtures — insert via service if missing.)
    const { data: customerReviewExisting } = await admin
      .from("product_reviews")
      .select("id")
      .eq("user_id", customerId)
      .eq("product_id", productId)
      .maybeSingle();
    if (!customerReviewExisting?.id) {
      const { error: customerReviewSeedError } = await admin.from("product_reviews").insert({
        product_id: productId,
        user_id: customerId,
        rating: 4,
        body: "Customer review seeded for admin own-id filter documentation.",
        location: "Kochi",
      });
      assert(
        !customerReviewSeedError,
        customerReviewSeedError?.message ?? "Could not seed a customer review for the leak doc.",
      );
    }

    const { data: unfilteredReviews, error: unfilteredReviewsError } = await other
      .from("product_reviews")
      .select("id, user_id");
    assert(!unfilteredReviewsError, unfilteredReviewsError?.message ?? "Admin could not select reviews.");
    assert(
      (unfilteredReviews ?? []).some((row) => row.user_id === customerId),
      "Documented assertion: without a user-id filter, admin RLS returns the customer's reviews too.",
    );

    // --- Own-id filter (what *FromSession helpers must keep) ------------------
    const { data: ownProfileRows, error: ownProfileError } = await other
      .from("profiles")
      .select("id, role")
      .eq("id", deskAdminId);
    assert(!ownProfileError, ownProfileError?.message ?? "Admin own-id profile select failed.");
    assert(
      (ownProfileRows ?? []).length === 1 && ownProfileRows[0].id === deskAdminId,
      "Admin own-id profile filter must return exactly the admin row.",
    );
    assert(
      !(ownProfileRows ?? []).some((row) => row.id === customerId),
      "Admin own-id profile filter must not return the customer.",
    );

    const { data: ownOrderRows, error: ownOrderError } = await other
      .from("orders")
      .select("id, user_id")
      .eq("user_id", deskAdminId);
    assert(!ownOrderError, ownOrderError?.message ?? "Admin own-id order select failed.");
    assert(
      (ownOrderRows ?? []).length >= 1 && (ownOrderRows ?? []).every((row) => row.user_id === deskAdminId),
      "Admin own-id order filter must return only the admin's orders.",
    );
    assert(
      !(ownOrderRows ?? []).some((row) => row.user_id === customerId || row.id === packOrderId),
      "Admin own-id order filter must not return the customer's pack order.",
    );

    const { data: ownOrderById, error: ownOrderByIdError } = await other
      .from("orders")
      .select("id, user_id")
      .eq("id", adminOwnOrderId)
      .eq("user_id", deskAdminId)
      .maybeSingle();
    assert(
      !ownOrderByIdError && ownOrderById?.id === adminOwnOrderId,
      ownOrderByIdError?.message ?? "Admin could not load their own order by id with user_id filter.",
    );
    const { data: foreignOrderHidden, error: foreignOrderHiddenError } = await other
      .from("orders")
      .select("id, user_id")
      .eq("id", packOrderId)
      .eq("user_id", deskAdminId)
      .maybeSingle();
    assert(!foreignOrderHiddenError, foreignOrderHiddenError?.message ?? "Foreign order probe failed.");
    assert(
      foreignOrderHidden == null,
      "Admin opening another user's order id with own user_id filter must get no row (account detail not-found).",
    );

    const { data: ownReviewRows, error: ownReviewError } = await other
      .from("product_reviews")
      .select("id, user_id")
      .eq("user_id", deskAdminId);
    assert(!ownReviewError, ownReviewError?.message ?? "Admin own-id review select failed.");
    assert(
      (ownReviewRows ?? []).length >= 1 && (ownReviewRows ?? []).every((row) => row.user_id === deskAdminId),
      "Admin own-id review filter must return only the admin's reviews.",
    );
    assert(
      !(ownReviewRows ?? []).some((row) => row.user_id === customerId),
      "Admin own-id review filter must not return the customer's reviews.",
    );

    // Returns: seed one open request each (service role bypasses INSERT eligibility), then own-id filter.
    const deliveredAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    await admin.from("shipments").upsert(
      {
        order_id: adminOwnOrderId,
        provider: "shiprocket",
        status: "delivered",
        awb: null,
        updated_at: deliveredAt,
      },
      { onConflict: "order_id" },
    );
    await admin.from("shipments").upsert(
      {
        order_id: packOrderId,
        provider: "shiprocket",
        status: "delivered",
        awb: null,
        updated_at: deliveredAt,
      },
      { onConflict: "order_id" },
    );
    const { data: adminReturnId, error: adminReturnError } = await admin
      .from("return_requests")
      .insert({
        order_id: adminOwnOrderId,
        user_id: deskAdminId,
        reason: "Admin own return for FromSession filter coverage.",
        status: "open",
      })
      .select("id")
      .single();
    assert(!adminReturnError && adminReturnId?.id, adminReturnError?.message ?? "Could not seed admin return.");
    const { data: customerReturnExisting } = await admin
      .from("return_requests")
      .select("id")
      .eq("order_id", packOrderId)
      .eq("user_id", customerId)
      .maybeSingle();
    if (!customerReturnExisting?.id) {
      const { error: customerReturnSeedError } = await admin.from("return_requests").insert({
        order_id: packOrderId,
        user_id: customerId,
        reason: "Customer return seeded for admin own-id filter documentation.",
        status: "open",
      });
      assert(
        !customerReturnSeedError,
        customerReturnSeedError?.message ?? "Could not seed a customer return request.",
      );
    }

    const { data: ownReturns, error: ownReturnsError } = await other
      .from("return_requests")
      .select("id, user_id, order_id")
      .eq("user_id", deskAdminId);
    assert(!ownReturnsError, ownReturnsError?.message ?? "Admin own-id return select failed.");
    assert(
      (ownReturns ?? []).length >= 1 && (ownReturns ?? []).every((row) => row.user_id === deskAdminId),
      "Admin own-id return filter must return only the admin's return requests.",
    );
    assert(
      !(ownReturns ?? []).some((row) => row.user_id === customerId || row.order_id === packOrderId),
      "Admin own-id return filter must not return the customer's return requests.",
    );
  }

  // Demote the desk account: pack reads of other people's orders must fail again.
  const { error: demoteError } = await admin.from("profiles").update({ role: "customer" }).eq("id", created[1]);
  assert(!demoteError, demoteError?.message ?? "Could not demote the desk role.");
  await other.auth.signOut();
  const demotedSignIn = await other.auth.signInWithPassword({ email: otherEmail, password });
  assert(!demotedSignIn.error, demotedSignIn.error?.message ?? "Demoted account could not sign in.");
  const { data: demotedBlocked } = await other.from("orders").select(packSelect).eq("id", packOrderId);
  assert((demotedBlocked ?? []).length === 0, "A demoted non-admin can still read another customer's order pack columns.");

  // v2.0.3 item 5: Auth itself must not change a password when the caller has
  // no session. App-level recovery AMR gating is covered in feature tests.
  {
    const resetGateEmail = `reset.gate.${stamp}@earthhitta.test`;
    const resetGatePassword = "ritual-test-pass";
    const resetGateNext = "ritual-test-pass-new";
    const { data: resetGateAuth, error: resetGateCreateError } = await admin.auth.admin.createUser({
      email: resetGateEmail,
      password: resetGatePassword,
      email_confirm: true,
      user_metadata: { full_name: "Reset Gate Fixture" },
    });
    assert(!resetGateCreateError && resetGateAuth?.user, resetGateCreateError?.message ?? "Could not create reset-gate fixture.");
    created.push(resetGateAuth.user.id);

    const noSession = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: noSessionUser } = await noSession.auth.getUser();
    assert(!noSessionUser?.user, "Anon client must have no recovery session for the reset-gate check.");

    const { error: noSessionUpdateError } = await noSession.auth.updateUser({ password: resetGateNext });
    assert(noSessionUpdateError, "updateUser without a session must fail (updatePassword gate).");

    const stillOld = await noSession.auth.signInWithPassword({
      email: resetGateEmail,
      password: resetGatePassword,
    });
    assert(!stillOld.error, stillOld.error?.message ?? "Original password must still sign in after no-session updateUser.");
    await noSession.auth.signOut();

    const rejectedNew = await noSession.auth.signInWithPassword({
      email: resetGateEmail,
      password: resetGateNext,
    });
    assert(rejectedNew.error, "New password must not work when updateUser ran without a session.");
  }

  // v2.0.3 item 4b: covering indexes on three FKs (leading column via pg_index /
  // pg_attribute — not by index name). Re-apply migration SQL is idempotent.
  {
    const fkCoveringTargets = [
      { table: "customer_notes", column: "author_id", fkey: "customer_notes_author_id_fkey" },
      { table: "order_refund_notes", column: "created_by", fkey: "order_refund_notes_created_by_fkey" },
      { table: "wishlist_items", column: "product_id", fkey: "wishlist_items_product_id_fkey" },
    ];

    function leadingFkIndexCount(table, column) {
      return Number(
        pgScalar(`
          SELECT count(*)::text
          FROM pg_index i
          JOIN pg_attribute a
            ON a.attrelid = i.indrelid
           AND a.attnum = i.indkey[0]
          WHERE i.indrelid = 'public.${table}'::regclass
            AND i.indisvalid
            AND a.attname = '${column}'
        `),
      );
    }

    // pg_index.indkey is int2vector (0-based); pg_constraint.conkey is int2[] (1-based).
    // generate_subscripts(i.indkey, 1) therefore yields 0..n-1, so the covering prefix
    // is k < cardinality(c.conkey), not k <= cardinality(c.conkey).
    const unindexedFkSql = `
      SELECT count(*)::text
      FROM pg_constraint c
      WHERE c.contype = 'f'
        AND c.connamespace = 'public'::regnamespace
        AND c.conname IN (
          'customer_notes_author_id_fkey',
          'order_refund_notes_created_by_fkey',
          'wishlist_items_product_id_fkey'
        )
        AND NOT EXISTS (
          SELECT 1
          FROM pg_index i
          WHERE i.indrelid = c.conrelid
            AND i.indisvalid
            AND (
              SELECT array_agg(i.indkey[k] ORDER BY k)
              FROM generate_subscripts(i.indkey, 1) AS k
              WHERE k < cardinality(c.conkey)
            ) = c.conkey
        )
    `;

    const policyFingerprintSql = `
      SELECT coalesce(
        string_agg(
          tablename || ':' || policyname || ':' || cmd || ':' || coalesce(qual, '') || ':' || coalesce(with_check, ''),
          '|'
          ORDER BY tablename, policyname, cmd
        ),
        ''
      )
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN ('customer_notes', 'order_refund_notes', 'wishlist_items')
    `;

    const functionFingerprintSql = `
      SELECT coalesce(
        string_agg(
          p.oid::regprocedure::text || ':' || md5(coalesce(pg_get_functiondef(p.oid), '')),
          '|'
          ORDER BY p.oid::regprocedure::text
        ),
        ''
      )
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN (
          'is_admin',
          'place_order',
          'set_default_customer_address',
          'mark_order_returned',
          'enqueue_email_outbox',
          'claim_email_outbox',
          'expire_stale_orders'
        )
    `;

    for (const target of fkCoveringTargets) {
      const count = leadingFkIndexCount(target.table, target.column);
      assert(
        count >= 1,
        `expected a valid index whose leading column is public.${target.table}.${target.column}, saw ${count}.`,
      );
    }

    const uniqueWishlistLead = pgScalar(`
      SELECT a.attname
      FROM pg_index i
      JOIN pg_class ic ON ic.oid = i.indexrelid
      JOIN pg_attribute a
        ON a.attrelid = i.indrelid
       AND a.attnum = i.indkey[0]
      WHERE ic.relname = 'wishlist_items_user_id_product_id_key'
    `);
    assert(
      uniqueWishlistLead === "user_id",
      `wishlist unique (user_id, product_id) must lead with user_id, saw '${uniqueWishlistLead}'.`,
    );
    const uniqueWishlistLeadsProductId = Number(
      pgScalar(`
        SELECT count(*)::text
        FROM pg_index i
        JOIN pg_class ic ON ic.oid = i.indexrelid
        JOIN pg_attribute a
          ON a.attrelid = i.indrelid
         AND a.attnum = i.indkey[0]
        WHERE ic.relname = 'wishlist_items_user_id_product_id_key'
          AND a.attname = 'product_id'
      `),
    );
    assert(
      uniqueWishlistLeadsProductId === 0,
      "user_id-led unique (user_id, product_id) must not count as covering wishlist_items.product_id.",
    );
    const createdAtLeadCount = leadingFkIndexCount("customer_notes", "created_at");
    assert(
      createdAtLeadCount === 0,
      `customer_notes.created_at appears only as the second column of (customer_id, created_at); leading-column helper must not count it, saw ${createdAtLeadCount}.`,
    );

    const unindexedBefore = Number(pgScalar(unindexedFkSql));
    assert(
      unindexedBefore === 0,
      `unindexed-FK query for the three item-4b FKs must return 0 rows, saw ${unindexedBefore}.`,
    );

    const policiesBefore = pgScalar(policyFingerprintSql);
    const functionsBefore = pgScalar(functionFingerprintSql);
    assert(policiesBefore.length > 0, "expected policies on customer_notes / order_refund_notes / wishlist_items.");
    assert(functionsBefore.length > 0, "expected public function fingerprint for policy/function unchanged check.");

    const migrationPath = fileURLToPath(
      new URL("../supabase/migrations/20270101120000_fk_covering_indexes.sql", import.meta.url),
    );
    execFileSync("psql", [resolveDbUrl(), "-v", "ON_ERROR_STOP=1", "-f", migrationPath], {
      encoding: "utf8",
    });

    for (const target of fkCoveringTargets) {
      const count = leadingFkIndexCount(target.table, target.column);
      assert(
        count >= 1,
        `after re-apply, expected a leading-column index on public.${target.table}.${target.column}, saw ${count}.`,
      );
    }

    const unindexedAfter = Number(pgScalar(unindexedFkSql));
    assert(
      unindexedAfter === 0,
      `after re-apply, unindexed-FK query must still return 0 rows, saw ${unindexedAfter}.`,
    );

    const policiesAfter = pgScalar(policyFingerprintSql);
    const functionsAfter = pgScalar(functionFingerprintSql);
    assert(
      policiesAfter === policiesBefore,
      "re-applying fk covering indexes migration must not change policies on the three tables.",
    );
    assert(
      functionsAfter === functionsBefore,
      "re-applying fk covering indexes migration must not change public function definitions.",
    );
  }

  console.log(`commerce checks passed (${assertions} assertions)`);
} finally {
  await admin.from("email_outbox").delete().like("idempotency_key", `commerce-outbox-${stamp}%`);
  await admin.from("email_outbox").delete().like("idempotency_key", `commerce-claim-${stamp}%`);
  await admin.from("email_outbox").delete().like("idempotency_key", "order:%:expired");
  await admin.from("email_outbox").delete().like("idempotency_key", "order:%:confirmation");
  await admin.from("email_outbox").delete().like("idempotency_key", "order:%:failed");

  await admin.from("newsletter_subscribers").delete().like("email", `nl.%.${stamp}@earthhitta.test`);
  await admin.from("inquiries").delete().like("email", `inq.%.${stamp}@earthhitta.test`);
  await admin.from("inquiry_attempts").delete().not("id", "is", null);
  // Discount fixtures: orders CASCADE redemptions; codes use ON DELETE RESTRICT.
  if (created.length > 0) {
    await admin.from("orders").delete().in("user_id", created);
  }
  await admin.from("discount_codes").delete().like("code", `%${stamp}`);

  if (created.length > 0) {
    await admin.from("customer_notes").delete().in("customer_id", created);
    await admin.from("return_requests").delete().in("user_id", created);
    await admin.from("wishlist_items").delete().in("user_id", created);
    await admin.from("customer_addresses").delete().in("user_id", created);
  }

  await admin.from("seo_entries").delete().like("path", `/commerce-seo-${stamp}%`);
  await admin.from("seo_entries").delete().eq("path", `/customer-seo-${stamp}`);
  await admin.from("products").delete().eq("slug", "hacked-product");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999999");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999998");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999990");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999991");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999992");
  await admin.from("botanicals").delete().eq("name", "RLS Botanical Probe");
  await admin.from("botanicals").delete().eq("name", "Admin Botanical Probe");
  await admin.from("craft_steps").delete().eq("title", "RLS Craft Probe");
  await admin.from("craft_steps").delete().eq("title", "Customer Craft Probe");
  await admin.from("craft_steps").delete().eq("title", "Admin Craft Probe");
  await admin.from("editorial_pages").delete().eq("slug", "rls-editorial-probe");
  await admin.from("editorial_pages").delete().eq("slug", "customer-editorial-probe");
  await admin.from("editorial_pages").delete().eq("slug", "admin-editorial-probe");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999997");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999996");
  await admin.from("product_images").delete().eq("id", "c9999999-9999-4999-8999-999999999999");
  await admin.from("product_images").delete().eq("id", "c9999999-9999-4999-8999-999999999998");
  await admin.from("product_images").delete().eq("id", "c9999999-9999-4999-8999-999999999997");
  await admin.from("product_images").delete().eq("url", "https://lh3.googleusercontent.com/rls-anon.png");
  await admin.from("product_images").delete().eq("url", "https://lh3.googleusercontent.com/rls-customer.png");
  await admin.from("product_variants").delete().eq("id", "d9999999-9999-4999-8999-999999999999");
  await admin.from("product_variants").delete().eq("id", "d9999999-9999-4999-8999-999999999998");
  await admin.from("product_variants").delete().eq("id", "d9999999-9999-4999-8999-999999999997");
  await admin.from("product_variants").delete().eq("id", "d9999999-9999-4999-8999-999999999996");
  await admin.from("product_variants").delete().eq("sku", "ANON-HACK");
  await admin.from("product_variants").delete().eq("sku", "CUST-HACK");
  await admin.from("product_variants").delete().eq("sku", "ADMIN-PROBE");
  await admin.from("product_variants").delete().eq("sku", "UNPUB-PROBE");
  await admin.from("product_variants").delete().eq("sku", "PUB-ACTIVE");
  await admin.from("product_variants").delete().eq("sku", "PUB-INACTIVE");
  await admin.storage.from("product-images").remove([
    `products/rls-probe-${stamp}.png`,
    `products/oversize-${stamp}.png`,
    `products/bad-mime-${stamp}.gif`,
    `products/bad-plain-${stamp}.txt`,
    `journal/rls-probe-${stamp}.png`,
    `journal/blocked-${stamp}.png`,
  ]);
  if (created.length > 0) {
    await admin.from("orders").delete().in("user_id", created);
  }
  for (const id of created) {
    await admin.auth.admin.deleteUser(id);
  }
  const { data: leftover } = await admin.from("products").select("stock").eq("id", productId).single();
  if (leftover && leftover.stock !== startingStock) {
    await admin.from("products").update({ stock: startingStock }).eq("id", productId);
  }
}

