import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { DeskFrame } from "@/app/admin/desk-chrome";
import { RouteLoading } from "@/components/storefront/route-loading";
import { requireAdmin } from "@/lib/auth";
import { noindexRobots } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  robots: noindexRobots,
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  await connection();
  const profile = await requireAdmin();
  const supabase = await createClient();
  const [placedResult, settingsResult] = await Promise.all([
    supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "placed"),
    supabase.from("store_settings").select("low_stock_threshold").eq("id", 1).single(),
  ]);
  if (placedResult.error || settingsResult.error) {
    console.error(placedResult.error ?? settingsResult.error);
    throw new Error("The desk could not load.");
  }

  const threshold = settingsResult.data?.low_stock_threshold ?? 0;
  const lowStockResult = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .lte("stock", threshold);
  if (lowStockResult.error) {
    console.error(lowStockResult.error);
    throw new Error("The desk could not load.");
  }

  return (
    <DeskFrame
      placedCount={placedResult.count ?? 0}
      lowStockCount={lowStockResult.count ?? 0}
      profile={{ full_name: profile.full_name, email: profile.email }}
    >
      {children}
    </DeskFrame>
  );
}
