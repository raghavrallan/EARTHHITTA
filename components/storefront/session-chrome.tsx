import Link from "next/link";
import { AccountMenu } from "@/components/storefront/account-menu";
import { BagBadge } from "@/components/storefront/bag-count";
import { Icon } from "@/components/storefront/icon";
import { getProfile } from "@/lib/auth";
import { getCartCount } from "@/lib/queries/commerce";

/**
 * One Suspense island for account menu + bag so getAuthUser / getProfile /
 * getCartCount share a single React cache() scope.
 */
export async function SessionChrome() {
  const [count, profile] = await Promise.all([getCartCount(), getProfile()]);
  return (
    <>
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
      <Link
        href="/cart"
        aria-label="Shopping bag"
        className="icon-only relative inline-flex h-9 w-9 items-center justify-center text-on-surface-variant hover:text-primary"
      >
        <Icon name="shopping_bag" className="text-[20px]" />
        <BagBadge count={count} />
      </Link>
    </>
  );
}

export function SessionChromeFallback() {
  return (
    <>
      <span className="hidden" />
      <Link
        href="/cart"
        aria-label="Shopping bag"
        className="icon-only relative inline-flex h-9 w-9 items-center justify-center text-on-surface-variant hover:text-primary"
      >
        <Icon name="shopping_bag" className="text-[20px]" />
        <BagBadge count={0} />
      </Link>
    </>
  );
}
