import { AccountMenu } from "@/components/storefront/account-menu";
import { BagBadge } from "@/components/storefront/bag-count";
import { getProfile } from "@/lib/auth";
import { getCartCount } from "@/lib/queries/commerce";

/** Streams bag count behind Suspense; shares getAuthUser via React cache(). */
export async function SessionBagBadge() {
  const count = await getCartCount();
  return <BagBadge count={count} />;
}

/** Streams account menu behind Suspense; shares getAuthUser via React cache(). */
export async function SessionAccountMenu() {
  const profile = await getProfile();
  return (
    <AccountMenu
      account={
        profile
          ? {
              name: profile.full_name || "Your account",
              email: profile.email,
              desk: profile.role === "admin",
            }
          : null
      }
    />
  );
}
