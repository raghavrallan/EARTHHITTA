import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { atOrUnderStock } from "@/app/admin/desk";
import { DeskFrame } from "@/app/admin/desk-chrome";
import { RouteLoading } from "@/components/storefront/route-loading";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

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
  const [placedResult, productsResult, settingsResult] = await Promise.all([
    supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "placed"),
    supabase.from("products").select("stock"),
    supabase.from("store_settings").select("low_stock_threshold").eq("id", 1).single(),
  ]);
  const failure = placedResult.error ?? productsResult.error ?? settingsResult.error;
  if (failure) {
    throw new Error(failure.message);
  }

  const threshold = settingsResult.data?.low_stock_threshold ?? 0;
  const lowStockCount = atOrUnderStock(
    (productsResult.data ?? []) as { stock: number }[],
    threshold,
  ).length;

  return (
    <DeskFrame
      placedCount={placedResult.count ?? 0}
      lowStockCount={lowStockCount}
      profile={{ full_name: profile.full_name, email: profile.email }}
    >
      {children}
    </DeskFrame>
  );
}
