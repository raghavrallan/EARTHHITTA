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

  console.log(`commerce checks passed (${assertions} assertions)`);
} finally {
  await admin.from("products").delete().eq("slug", "hacked-product");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999999");
  await admin.from("products").delete().eq("id", "b9999999-9999-4999-8999-999999999998");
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

