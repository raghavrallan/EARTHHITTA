import { Suspense } from "react";
import { saveSettings } from "@/app/admin/actions";
import { DeskNotice } from "@/app/admin/desk-ui";
import { RouteLoading } from "@/components/storefront/route-loading";
import { fieldClass, primaryButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

interface SettingsRow {
  announcement: string;
  free_shipping_threshold_cents: number;
  shipping_cents: number;
  minimum_order_cents: number;
  tax_rate_bps: number;
  low_stock_threshold: number;
  currency: string;
}

export default function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Settings searchParams={searchParams} />
    </Suspense>
  );
}

async function Settings({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  await requireAdmin();
  const { notice } = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("store_settings")
    .select("announcement, free_shipping_threshold_cents, shipping_cents, minimum_order_cents, tax_rate_bps, low_stock_threshold, currency")
    .eq("id", 1)
    .single();
  if (error) {
    throw new Error(error.message);
  }
  const settings = data as SettingsRow;

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <DeskNotice notice={notice} />
      <section className="rounded-2xl border border-outline-variant/70 bg-surface-low p-5">
        <p className="font-body text-label-sm uppercase tracking-wider text-secondary">Currency</p>
        <p className="mt-2 font-display text-headline-sm text-primary">{settings.currency}</p>
        <p className="mt-2 font-body text-body text-on-surface-variant">
          Prices on the shop are rupees. This form does not change the currency.
        </p>
        <form action={saveSettings} className="mt-6 grid gap-4">
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Announcement
            <textarea name="announcement" required rows={3} defaultValue={settings.announcement} className={fieldClass} />
            <p className="font-body text-label-sm text-on-surface-variant">
              Use <code className="font-mono">{"{{minimum_order}}"}</code> where an amount should
              follow the minimum order setting. Do not hardcode a rupee threshold below that minimum.
            </p>
          </label>
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Free shipping from (rupees)
            <input
              name="freeShipping"
              required
              inputMode="decimal"
              defaultValue={(settings.free_shipping_threshold_cents / 100).toFixed(2)}
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Shipping amount (rupees)
            <input
              name="shipping"
              required
              inputMode="decimal"
              defaultValue={(settings.shipping_cents / 100).toFixed(2)}
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Minimum order (rupees)
            <input
              name="minimumOrder"
              required
              inputMode="decimal"
              defaultValue={(settings.minimum_order_cents / 100).toFixed(2)}
              className={fieldClass}
            />
            <span className="font-body text-body normal-case tracking-normal text-on-surface-variant">
              Orders below this amount cannot be placed. Set to 0 for no minimum.
            </span>
          </label>
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Tax basis points
            <input
              name="taxRateBps"
              type="number"
              min={0}
              max={10000}
              required
              defaultValue={settings.tax_rate_bps}
              className={fieldClass}
            />
            <span className="font-body text-body normal-case tracking-normal text-on-surface-variant">
              100 basis points is 1 percent. 0 charges no tax.
            </span>
          </label>
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Low-stock threshold
            <input
              name="lowStockThreshold"
              type="number"
              min={0}
              max={100000}
              required
              defaultValue={settings.low_stock_threshold}
              className={fieldClass}
            />
          </label>
          <button className={primaryButton}>Save settings</button>
        </form>
      </section>
    </div>
  );
}
