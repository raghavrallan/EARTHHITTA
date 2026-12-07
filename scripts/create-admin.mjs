import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
for (const line of text.split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.LOCAL_ADMIN_EMAIL;
const password = process.env.LOCAL_ADMIN_PASSWORD;

if (!url || !service || !email || !password) {
  throw new Error("Set SUPABASE_SERVICE_ROLE_KEY, LOCAL_ADMIN_EMAIL, and LOCAL_ADMIN_PASSWORD in .env.local.");
}

const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const existing = await admin.auth.admin.listUsers();
const found = existing.data.users.find((user) => user.email === email);
let userId = found?.id;

if (!userId) {
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Earthhitta Desk" },
  });
  if (created.error || !created.data.user) {
    throw new Error(created.error?.message ?? "Could not create the admin account.");
  }
  userId = created.data.user.id;
}

const { error } = await admin.from("profiles").update({ role: "admin" }).eq("id", userId);
if (error) {
  throw new Error(error.message);
}

console.log(`Admin ready for ${email}`);
