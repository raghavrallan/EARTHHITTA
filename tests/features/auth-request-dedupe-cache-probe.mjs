/**
 * Subprocess probe: under --conditions=react-server with a request-scoped
 * cache dispatcher, repeated getAuthUser / getProfile / getCartCount share
 * one auth.getUser() call. Prints JSON { getUserCalls } on stdout.
 */
import * as React from "react";

const internals = React.__SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
if (!internals) {
  console.error("missing React server internals");
  process.exit(2);
}

const typeCaches = new Map();
internals.A = {
  getCacheForType(create) {
    let entry = typeCaches.get(create);
    if (!entry) {
      entry = create();
      typeCaches.set(create, entry);
    }
    return entry;
  },
};

let getUserCalls = 0;
globalThis.__featureTest = {
  supabase: {
    auth: {
      async getSession() {
        return {
          data: {
            session: {
              access_token: "probe-access-token",
              user: {
                id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
                email: "buyer@example.com",
              },
            },
          },
          error: null,
        };
      },
      async getUser() {
        getUserCalls += 1;
        return {
          data: {
            user: {
              id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
              email: "buyer@example.com",
            },
          },
          error: null,
        };
      },
    },
    from(table) {
      if (table === "profiles") {
        return {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          limit() {
            return this;
          },
          single: async () => ({
            data: {
              id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
              email: "buyer@example.com",
              full_name: "Buyer",
              role: "customer",
            },
            error: null,
          }),
          maybeSingle: async () => ({
            data: {
              id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
              email: "buyer@example.com",
              full_name: "Buyer",
              role: "customer",
            },
            error: null,
          }),
        };
      }
      if (table === "carts") {
        return {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          limit() {
            return this;
          },
          maybeSingle: async () => ({
            data: { cart_items: [{ quantity: 2 }] },
            error: null,
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  },
};

const auth = await import("../../lib/auth.ts");
const commerce = await import("../../lib/queries/commerce.ts");

await auth.getAuthUser();
await auth.getAuthUser();
await auth.getProfile();
await auth.getProfile();
await commerce.getCartCount();
await commerce.getCartCount();

console.log(JSON.stringify({ getUserCalls }));
