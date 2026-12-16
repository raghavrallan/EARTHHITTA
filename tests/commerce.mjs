import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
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

/** Local Supabase Postgres only. Used for pg_catalog checks that PostgREST cannot express. */
function pgScalar(sql) {
  const dbUrl =
    process.env.SUPABASE_DB_URL ||
    process.env.DB_URL ||
    "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  try {
    return execFileSync("psql", [dbUrl, "-v", "ON_ERROR_STOP=1", "-tAc", sql], {
      encoding: "utf8",
    }).trim();
  } catch (err) {
    const detail = err.stderr?.toString?.() || err.message;
    throw new Error(`pg catalog query failed: ${detail}`);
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

  const { data: anonOrders, error: anonError } = await createClient(url, anon).from("orders").select("id");
  assert(anonError || (anonOrders ?? []).length === 0, "Anonymous visitors can read orders.");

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

  const adminWrite = await other.from("products").insert({
    ...productRow,
    id: probeId,
    name: "Admin Test Product",
    slug: "admin-test-product",
    price_cents: 100,
    stock: 10,
  });
  assert(!adminWrite.error, `Admin should be able to insert products: ${adminWrite.error?.message}`);

  const adminUpdate = await other.from("products").update({ stock: 15 }).eq("id", probeId);
  assert(!adminUpdate.error, `Admin should be able to update products: ${adminUpdate.error?.message}`);
  const { data: updatedProbe } = await admin.from("products").select("stock").eq("id", probeId).single();
  assert(updatedProbe?.stock === 15, `Admin update did not change stock, saw ${updatedProbe?.stock}.`);

  const adminDelete = await other.from("products").delete().eq("id", probeId);
  assert(!adminDelete.error, `Admin should be able to delete products: ${adminDelete.error?.message}`);
  const { data: deletedProbe } = await admin.from("products").select("id").eq("id", probeId).maybeSingle();
  assert(!deletedProbe, "Admin delete left the probe in place.");

  // delete_review: one SECURITY DEFINER overload, fixed search_path, execute revoked from PUBLIC/anon.
  assert(pgScalar(`
    SELECT COUNT(*)::text
    FROM pg_proc
    WHERE proname = 'delete_review'
      AND pronamespace = 'public'::regnamespace
  `) === "1", "Expected exactly one public.delete_review overload.");
  // psql -tAc prints bare booleans as t/f; boolean::text is true/false.
  assert(pgScalar(`
    SELECT prosecdef
    FROM pg_proc
    WHERE proname = 'delete_review'
      AND pronamespace = 'public'::regnamespace
  `) === "t", "delete_review must be SECURITY DEFINER.");
  assert(pgScalar(`
    SELECT COALESCE(array_to_string(proconfig, ','), '')
    FROM pg_proc
    WHERE proname = 'delete_review'
      AND pronamespace = 'public'::regnamespace
  `).includes("search_path=public"), "delete_review must fix search_path to public.");
  assert(
    pgScalar(`SELECT has_function_privilege('public', 'public.delete_review(uuid)', 'EXECUTE')`) === "f",
    "PUBLIC must not execute delete_review.",
  );
  assert(
    pgScalar(`SELECT has_function_privilege('anon', 'public.delete_review(uuid)', 'EXECUTE')`) === "f",
    "anon must not execute delete_review.",
  );
  assert(
    pgScalar(`SELECT has_function_privilege('authenticated', 'public.delete_review(uuid)', 'EXECUTE')`) === "t",
    "authenticated must execute delete_review.",
  );

  // Review moderation: admin may delete via delete_review; another customer may not.
  // submit_review accepts any non-cancelled order (including the earlier expired one).
  const { data: eligibleOrder } = await buyer
    .from("orders")
    .select("id, status")
    .eq("status", "expired")
    .limit(1)
    .maybeSingle();
  assert(eligibleOrder?.id, "Need a non-cancelled order before submitting a review.");

  const reviewBody = "The tea settled the evening and the tin arrived warm from the kitchen.";
  const { data: reviewId, error: submitReviewError } = await buyer.rpc("submit_review", {
    p_product: productId,
    p_rating: 5,
    p_body: reviewBody,
    p_location: "Kochi",
  });
  assert(!submitReviewError && reviewId, submitReviewError?.message ?? "Review was not submitted.");

  const { data: ratingsBefore, error: ratingsBeforeError } = await buyer.rpc("review_rating_rows");
  assert(!ratingsBeforeError, ratingsBeforeError?.message ?? "review_rating_rows failed before delete.");
  const ratingCountBefore = (ratingsBefore ?? []).filter((row) => row.product_id === productId).length;
  assert(ratingCountBefore >= 1, "Storefront rating rows missed the new review.");

  const strangerEmail = `stranger.${stamp}@earthhitta.test`;
  const strangerCreated = await admin.auth.admin.createUser({
    email: strangerEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Stranger Test" },
  });
  assert(!strangerCreated.error && strangerCreated.data.user, strangerCreated.error?.message ?? "Stranger missing.");
  created.push(strangerCreated.data.user.id);
  const stranger = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const strangerSignIn = await stranger.auth.signInWithPassword({ email: strangerEmail, password });
  assert(!strangerSignIn.error, "Stranger could not sign in.");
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
  assert(!adminDeskError && (adminDeskList ?? []).some((row) => row.id === reviewId), adminDeskError?.message ?? "Admin could not list the review for the desk.");
  const { data: ownerSeesOwn } = await buyer.from("product_reviews").select("id").eq("id", reviewId);
  assert((ownerSeesOwn ?? []).some((row) => row.id === reviewId), "Author lost select on their own review.");
  const { data: strangerHidden } = await stranger.from("product_reviews").select("id").eq("id", reviewId);
  assert((strangerHidden ?? []).length === 0, "RLS let a non-owner customer read another person's review.");
  const { data: anonReviews, error: anonReviewsError } = await guest.from("product_reviews").select("id");
  assert(anonReviewsError || (anonReviews ?? []).length === 0, "Anonymous visitors can select product_reviews.");

  const { data: listedBefore } = await buyer.rpc("list_reviews", { p_product: productId, p_limit: 50 });
  assert(
    (listedBefore ?? []).some((row) => row.id === reviewId),
    "list_reviews did not include the new review.",
  );

  const adminReviewDelete = await other.rpc("delete_review", { p_review: reviewId });
  assert(!adminReviewDelete.error, adminReviewDelete.error?.message ?? "Admin delete_review failed.");
  const { data: listedAfter } = await buyer.rpc("list_reviews", { p_product: productId, p_limit: 50 });
  assert(
    !(listedAfter ?? []).some((row) => row.id === reviewId),
    "list_reviews still returned the deleted review.",
  );
  const { data: reviewRow } = await admin.from("product_reviews").select("id").eq("id", reviewId).maybeSingle();
  assert(!reviewRow, "delete_review left the review row in place.");

  const { data: ratingsAfter, error: ratingsAfterError } = await buyer.rpc("review_rating_rows");
  assert(!ratingsAfterError, ratingsAfterError?.message ?? "review_rating_rows failed after delete.");
  const ratingCountAfter = (ratingsAfter ?? []).filter((row) => row.product_id === productId).length;
  assert(
    ratingCountAfter === ratingCountBefore - 1,
    `Storefront rating aggregate did not drop after delete (before ${ratingCountBefore}, after ${ratingCountAfter}).`,
  );

  // Author path unchanged: after moderation, the buyer can submit again and delete their own review.
  const { data: ownReviewId, error: ownSubmitError } = await buyer.rpc("submit_review", {
    p_product: productId,
    p_rating: 4,
    p_body: "A second note after moderation cleared the first review from the shelf.",
    p_location: "Kochi",
  });
  assert(!ownSubmitError && ownReviewId, ownSubmitError?.message ?? "Author could not submit again.");
  const ownDelete = await buyer.rpc("delete_review", { p_review: ownReviewId });
  assert(!ownDelete.error, ownDelete.error?.message ?? "Author could not delete own review.");

  console.log(`commerce checks passed (${assertions} assertions)`);
} finally {
  await admin.from("products").delete().eq("slug", "hacked-product");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999999");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999998");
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

