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
  sanctuary_eyebrow: string;
  sanctuary_title: string;
  sanctuary_body: string;
  sanctuary_note: string;
  footer_blurb: string;
  footer_origin_label: string;
  footer_origin: string;
  newsletter_title: string;
  newsletter_body: string;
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
    .select(
      "announcement, free_shipping_threshold_cents, shipping_cents, minimum_order_cents, tax_rate_bps, low_stock_threshold, currency, sanctuary_eyebrow, sanctuary_title, sanctuary_body, sanctuary_note, footer_blurb, footer_origin_label, footer_origin, newsletter_title, newsletter_body",
    )
    .eq("id", 1)
    .single();
  if (error) {
    throw new Error(error.message);
  }
  const settings = data as SettingsRow;

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <DeskNotice notice={notice} />
      <form action={saveSettings} className="flex flex-col gap-6">
        <section className="rounded-2xl border border-outline-variant/70 bg-surface-low p-5">
          <p className="font-body text-label-sm uppercase tracking-wider text-secondary">Currency</p>
          <p className="mt-2 font-display text-headline-sm text-primary">{settings.currency}</p>
          <p className="mt-2 font-body text-body text-on-surface-variant">
            Prices on the shop are rupees. This form does not change the currency.
          </p>
          <div className="mt-6 grid gap-4">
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
          </div>
        </section>

        <section className="rounded-2xl border border-outline-variant/70 bg-surface-low p-5">
          <p className="font-body text-label-sm uppercase tracking-wider text-secondary">Sanctuary copy</p>
          <p className="mt-2 font-body text-body text-on-surface-variant">
            Home sanctuary band on the storefront.
          </p>
          <div className="mt-6 grid gap-4">
            <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
              Eyebrow
              <input
                name="sanctuaryEyebrow"
                required
                maxLength={120}
                defaultValue={settings.sanctuary_eyebrow}
                className={fieldClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
              Title
              <input
                name="sanctuaryTitle"
                required
                maxLength={200}
                defaultValue={settings.sanctuary_title}
                className={fieldClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
              Body
              <textarea
                name="sanctuaryBody"
                required
                rows={3}
                maxLength={2000}
                defaultValue={settings.sanctuary_body}
                className={fieldClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
              Note
              <textarea
                name="sanctuaryNote"
                required
                rows={2}
                maxLength={2000}
                defaultValue={settings.sanctuary_note}
                className={fieldClass}
              />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-outline-variant/70 bg-surface-low p-5">
          <p className="font-body text-label-sm uppercase tracking-wider text-secondary">Newsletter copy</p>
          <p className="mt-2 font-body text-body text-on-surface-variant">
            Footer newsletter title and body on every storefront page.
          </p>
          <div className="mt-6 grid gap-4">
            <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
              Title
              <input
                name="newsletterTitle"
                required
                maxLength={200}
                defaultValue={settings.newsletter_title}
                className={fieldClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
              Body
              <textarea
                name="newsletterBody"
                required
                rows={3}
                maxLength={2000}
                defaultValue={settings.newsletter_body}
                className={fieldClass}
              />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-outline-variant/70 bg-surface-low p-5">
          <p className="font-body text-label-sm uppercase tracking-wider text-secondary">Footer copy</p>
          <p className="mt-2 font-body text-body text-on-surface-variant">
            Storefront footer blurb and origin line.
          </p>
          <div className="mt-6 grid gap-4">
            <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
              Blurb
              <textarea
                name="footerBlurb"
                required
                rows={3}
                maxLength={2000}
                defaultValue={settings.footer_blurb}
                className={fieldClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
              Origin label
              <input
                name="footerOriginLabel"
                required
                maxLength={120}
                defaultValue={settings.footer_origin_label}
                className={fieldClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
              Origin
              <input
                name="footerOrigin"
                required
                maxLength={200}
                defaultValue={settings.footer_origin}
                className={fieldClass}
              />
            </label>
          </div>
        </section>

        <button className={primaryButton}>Save settings</button>
      </form>
    </div>
  );
}
