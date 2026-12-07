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
const buyerEmail = `buyer.${stamp}@earthhitta.test`;
const otherEmail = `other.${stamp}@earthhitta.test`;
const password = "ritual-test-pass";

const { data: before } = await admin.from("products").select("stock").eq("id", productId).single();
assert(before, "Mindful Herbal Tea is missing from the catalog.");
const startingStock = before.stock;

const created = [];

try {
  for (const email of [buyerEmail, otherEmail]) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: email.startsWith("buyer") ? "Buyer Test" : "Other Test" },
    });
    if (error || !data.user) {
      throw new Error(error?.message ?? "Could not create a test account.");
    }
    created.push(data.user.id);
  }

  const buyer = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const other = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const buyerSignIn = await buyer.auth.signInWithPassword({ email: buyerEmail, password });
  const otherSignIn = await other.auth.signInWithPassword({ email: otherEmail, password });
  assert(!buyerSignIn.error && !otherSignIn.error, "Test accounts could not sign in.");

  const { data: cart, error: cartError } = await buyer.from("carts").select("id").single();
  assert(!cartError && cart, "A new account did not receive a bag.");

  const inserted = await buyer.from("cart_items").insert({
    cart_id: cart.id,
    product_id: productId,
    quantity: 3,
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
  const short = await buyer.rpc("place_order", { ...address, p_phone: "12345" });
  assert(short.error, "A short phone was accepted.");
  assert(!short.data, "A short phone returned an order.");
  assert(String(short.error.message).includes("10 digits"), short.error.message);
  const { data: stockAfterShort } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(stockAfterShort.stock === startingStock, `A short phone changed stock, saw ${stockAfterShort.stock}.`);

  const { data: orderId, error: orderError } = await buyer.rpc("place_order", address);
  assert(!orderError && orderId, orderError?.message ?? "Order was not placed.");

  const { data: after } = await admin.from("products").select("stock").eq("id", productId).single();
  assert(after.stock === startingStock - 3, `Stock should fall by 3, saw ${after.stock}.`);

  const { data: ownOrder } = await buyer
    .from("orders")
    .select("id, subtotal_cents, shipping_cents, tax_cents, total_cents, status, phone, payment_status")
    .eq("id", orderId)
    .single();
  assert(ownOrder?.status === "placed", "The buyer cannot read the placed order.");
  assert(ownOrder.subtotal_cents === 9600, `Three teas should subtotal 9600 cents, saw ${ownOrder.subtotal_cents}.`);
  assert(ownOrder.shipping_cents === 0, `Orders at or above ₹75 ship free, saw ${ownOrder.shipping_cents}.`);
  assert(ownOrder.tax_cents === 0, `Tax should follow the shop setting, saw ${ownOrder.tax_cents}.`);
  assert(ownOrder.total_cents === 9600, `Total should be 9600 cents, saw ${ownOrder.total_cents}.`);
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

  const small = await buyer.from("cart_items").insert({
    cart_id: cart.id,
    product_id: productId,
    quantity: 1,
  });
  assert(!small.error, small.error?.message ?? "Could not add a single tin.");
  const { data: smallId, error: smallError } = await buyer.rpc("place_order", {
    ...address,
    p_phone: "+91 90000 00002",
  });
  assert(!smallError && smallId, smallError?.message ?? "Small order was not placed.");
  const { data: smallOrder } = await buyer
    .from("orders")
    .select("subtotal_cents, shipping_cents, total_cents, phone, payment_status")
    .eq("id", smallId)
    .single();
  assert(smallOrder.subtotal_cents === 3200, `One tea should subtotal 3200, saw ${smallOrder.subtotal_cents}.`);
  assert(smallOrder.shipping_cents === 800, `Delivery under ₹75 should be 800 paise, saw ${smallOrder.shipping_cents}.`);
  assert(smallOrder.total_cents === 4000, `Small order total should be 4000, saw ${smallOrder.total_cents}.`);
  assert(smallOrder.phone === "+91 90000 00002", `Formatted phone should be stored as entered, saw ${smallOrder.phone}.`);
  assert(smallOrder.payment_status === "unpaid", `Small order should stay unpaid, saw ${smallOrder.payment_status}.`);
  const { error: smallCancel } = await buyer.rpc("cancel_order", { p_order: smallId });
  assert(!smallCancel, smallCancel?.message ?? "Small order cancel failed.");

  const { data: anonOrders, error: anonError } = await createClient(url, anon).from("orders").select("id");
  assert(anonError || (anonOrders ?? []).length === 0, "Anonymous visitors can read orders.");

  console.log("commerce checks passed");
} finally {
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
