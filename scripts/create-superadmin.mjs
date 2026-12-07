import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
for (const line of text.split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

async function ensureAdmin(email, password, fullName) {
  const existing = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (existing.error) {
    throw new Error(existing.error.message);
  }
  let user = existing.data.users.find((row) => row.email === email);
  if (!user) {
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (created.error || !created.data.user) {
      throw new Error(created.error?.message ?? "Could not create the account.");
    }
    user = created.data.user;
  }
  const { error } = await admin.from("profiles").update({ role: "admin", full_name: fullName }).eq("id", user.id);
  if (error) {
    throw new Error(error.message);
  }
  return user.id;
}

async function placeIfEmpty(email, password, fullName, slug, line1) {
  const client = createClient(url, secret, { auth: { persistSession: true, autoRefreshToken: false } });
  const signed = await client.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.user) {
    throw new Error(signed.error?.message ?? "Could not sign in.");
  }
  const orders = await client
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("user_id", signed.data.user.id);
  if (orders.error) {
    throw new Error(orders.error.message);
  }
  if ((orders.count ?? 0) > 0) {
    console.log(`${email} already has orders`);
    return;
  }
  const product = await client.from("products").select("id, name").eq("slug", slug).single();
  if (product.error || !product.data) {
    throw new Error(product.error?.message ?? "Formulation missing.");
  }
  const cart = await client.from("carts").select("id").eq("user_id", signed.data.user.id).single();
  if (cart.error || !cart.data) {
    throw new Error(cart.error?.message ?? "Cart missing.");
  }
  const line = await client
    .from("cart_items")
    .select("id")
    .eq("cart_id", cart.data.id)
    .eq("product_id", product.data.id)
    .maybeSingle();
  if (!line.data) {
    const inserted = await client.from("cart_items").insert({
      cart_id: cart.data.id,
      product_id: product.data.id,
      quantity: 1,
    });
    if (inserted.error) {
      throw new Error(inserted.error.message);
    }
  }
  const placed = await client.rpc("place_order", {
    p_full_name: fullName,
    p_line1: line1,
    p_city: "Kochi",
    p_region: "Kerala",
    p_postal_code: "682001",
    p_country: "India",
    p_phone: "9000000000",
  });
  if (placed.error) {
    throw new Error(placed.error.message);
  }
  console.log(`${email} order ${placed.data} (${product.data.name})`);
}

const superEmail = process.env.SUPERADMIN_EMAIL;
const superPassword = process.env.SUPERADMIN_PASSWORD;
if (!superEmail || !superPassword) {
  throw new Error("Set SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD in .env.local.");
}

await ensureAdmin(superEmail, superPassword, "Earthhitta Superadmin");
await placeIfEmpty(superEmail, superPassword, "Earthhitta Superadmin", "mindful-herbal-tea", "18 Canal Road");

const deskEmail = process.env.LOCAL_ADMIN_EMAIL;
const deskPassword = process.env.LOCAL_ADMIN_PASSWORD;
if (deskEmail && deskPassword) {
  await placeIfEmpty(deskEmail, deskPassword, "Earthhitta Desk", "kumkumadi-face-oil", "12 Spice Lane");
}

console.log("Superadmin ready");
