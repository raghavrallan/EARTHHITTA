import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AccountNav } from "@/components/account/account-nav";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { requireProfile } from "@/lib/auth";
import { listAccountOrders, orderFigures } from "@/lib/queries/account";
import { getCartCount } from "@/lib/queries/commerce";
import { noindexRobots } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  robots: noindexRobots,
};

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const profile = await requireProfile("/account");
  const supabase = await createClient();
  const [{ data }, orders, bagCount] = await Promise.all([
    supabase.from("profiles").select("created_at").eq("id", profile.id).single(),
    listAccountOrders(profile.id),
    getCartCount(),
  ]);
  const figures = orderFigures(orders);
  const joined = data?.created_at
    ? new Date(data.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : null;

  return (
    <StoreFrame>
      <div className="mx-auto grid w-full max-w-[1440px] gap-8 px-5 py-10 md:px-10 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12 lg:px-12 lg:py-14">
        <aside className="flex flex-col gap-6">
          <div>
            <p className="font-body text-label uppercase text-secondary">Account</p>
            <h1 className="mt-2 font-display text-headline-md text-primary">{profile.full_name || "Your account"}</h1>
            <p className="mt-2 font-body text-body text-on-surface-variant">{profile.email}</p>
            {joined ? <p className="mt-1 font-body text-body text-on-surface-variant">Joined {joined}</p> : null}
          </div>
          <AccountNav
            desk={profile.role === "admin"}
            openOrders={figures.open}
            spentCents={figures.spentCents}
            bagCount={bagCount}
          />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </StoreFrame>
  );
}
