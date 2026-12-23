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
  const { count, error } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("status", "placed");
  if (error) {
    throw new Error(error.message);
  }

  return (
    <DeskFrame
      placedCount={count ?? 0}
      profile={{ full_name: profile.full_name, email: profile.email }}
    >
      {children}
    </DeskFrame>
  );
}
