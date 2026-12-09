import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
for (const line of text.split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
}

const [email, password, ...nameParts] = process.argv.slice(2);
const fullName = nameParts.join(" ").trim() || email;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !service || !email || !password || password.length < 8) {
  console.error("Usage: node scripts/create-superadmin.mjs <email> <password> [full name]");
  console.error("There is no separate superadmin role. This sets profiles.role to admin.");
  console.error("The password needs at least 8 characters. It is not stored in .env.local.");
  process.exit(1);
}

const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const existing = await admin.auth.admin.listUsers();
if (existing.error) {
  throw new Error(existing.error.message);
}
const found = existing.data.users.find((user) => user.email === email);
let userId = found?.id;

if (!userId) {
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (created.error || !created.data.user) {
    throw new Error(created.error?.message ?? "Could not create the admin account.");
  }
  userId = created.data.user.id;
}

const { error } = await admin.from("profiles").update({ role: "admin", full_name: fullName }).eq("id", userId);
if (error) {
  throw new Error(error.message);
}

console.log(`Admin ready for ${email}`);
