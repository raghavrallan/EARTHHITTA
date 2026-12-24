import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { withQuery } from "@/app/admin/desk";
import {
  DeskNotice,
  DeskPanel,
  DeskTable,
  EmptyNote,
  deskCell,
  deskHead,
} from "@/app/admin/desk-ui";
import {
  createPromoCode,
  togglePromoCodeActive,
  updatePromoCode,
} from "@/app/admin/promos/actions";
import { RouteLoading } from "@/components/storefront/route-loading";
import { fieldClass, primaryButton, quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import {
  formatPromoDiscountLabel,
  paiseToRupeesInput,
  parsePromoId,
  toDatetimeLocalValue,
} from "@/lib/promo-desk";
import { createClient } from "@/lib/supabase/server";

interface PromoRow {
  id: string;
  code: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  max_uses: number | null;
  per_user_limit: number | null;
  min_subtotal_paise: number;
  used_count: number;
  created_at: string;
  updated_at: string;
}

function formatTimestamp(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
}

function ActiveBadge({ active }: { active: boolean }) {
  const tone = active ? "bg-primary/10 text-primary" : "bg-surface-container text-on-surface-variant";
  return (
    <span className={`inline-block rounded-[0.125rem] px-2 py-0.5 font-body text-label-sm ${tone}`}>
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function usageLabel(row: PromoRow): string {
  const used = row.used_count;
  const cap = row.max_uses == null ? "unlimited" : String(row.max_uses);
  const perUser =
    row.per_user_limit == null ? "no per-customer cap" : `${row.per_user_limit}/customer`;
  return `${used} / ${cap} · ${perUser}`;
}

function windowLabel(row: PromoRow): string {
  if (!row.starts_at && !row.ends_at) {
    return "Always";
  }
  return `${formatTimestamp(row.starts_at)} → ${formatTimestamp(row.ends_at)}`;
}

export default function AdminPromosPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; edit?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Promos" />}>
      <AdminPromos searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminPromos({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; edit?: string }>;
}) {
  await connection();
  await requireAdmin();
  const params = await searchParams;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("discount_codes")
    .select(
      "id, code, discount_type, discount_value, active, starts_at, ends_at, max_uses, per_user_limit, min_subtotal_paise, used_count, created_at, updated_at",
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    console.error("[admin/promos] list failed");
    throw new Error("Promo codes could not be loaded.");
  }

  const rows = (data ?? []) as PromoRow[];
  const editId = params.edit && params.edit !== "new" ? parsePromoId(params.edit) : null;
  const editing =
    params.edit === "new"
      ? "new"
      : rows.find((row) => row.id === params.edit) ?? null;
  const editingExact =
    editId?.ok && !editing
      ? (((
          await supabase
            .from("discount_codes")
            .select(
              "id, code, discount_type, discount_value, active, starts_at, ends_at, max_uses, per_user_limit, min_subtotal_paise, used_count, created_at, updated_at",
            )
            .eq("id", editId.id)
            .maybeSingle()
        ).data as PromoRow | null) ?? null)
      : editing;

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <p className="font-body text-body text-on-surface-variant">
        Create and manage discount codes. Fixed amounts are entered in rupees and stored as paise.
        Live redemption counts come from <code className="font-body text-label-sm">used_count</code>.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <Link href={withQuery("/admin/promos", { edit: "new" })} className={quietButton}>
          New promo
        </Link>
      </div>

      {editingExact === "new" ? (
        <DeskPanel id="promo-editor">
          <EditorHeading title="New promo" closeHref="/admin/promos" />
          <PromoForm />
        </DeskPanel>
      ) : null}
      {editingExact && editingExact !== "new" ? (
        <DeskPanel id="promo-editor">
          <EditorHeading title={editingExact.code} closeHref="/admin/promos" />
          <PromoForm promo={editingExact} />
        </DeskPanel>
      ) : null}

      {rows.length === 0 ? (
        <EmptyNote>No promo codes yet.</EmptyNote>
      ) : (
        <DeskTable className="min-w-[56rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                Code
              </th>
              <th scope="col" className={deskHead}>
                Discount
              </th>
              <th scope="col" className={deskHead}>
                Status
              </th>
              <th scope="col" className={deskHead}>
                Redemptions
              </th>
              <th scope="col" className={deskHead}>
                Min subtotal
              </th>
              <th scope="col" className={deskHead}>
                Window
              </th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const open = editingExact !== "new" && editingExact?.id === row.id;
              return (
                <tr key={row.id} className={open ? "bg-surface-container" : undefined}>
                  <td className={`${deskCell} font-body text-body`}>{row.code}</td>
                  <td className={deskCell}>
                    {formatPromoDiscountLabel(row.discount_type, row.discount_value)}
                  </td>
                  <td className={deskCell}>
                    <ActiveBadge active={row.active} />
                  </td>
                  <td className={`${deskCell} tabular-nums`}>{usageLabel(row)}</td>
                  <td className={`${deskCell} tabular-nums`}>
                    {row.min_subtotal_paise > 0 ? formatMoney(row.min_subtotal_paise) : "—"}
                  </td>
                  <td className={deskCell}>{windowLabel(row)}</td>
                  <td className={deskCell}>
                    <div className="flex flex-wrap items-center gap-3">
                      <form action={togglePromoCodeActive}>
                        <input type="hidden" name="id" value={row.id} />
                        <input type="hidden" name="active" value={row.active ? "0" : "1"} />
                        <button type="submit" className={quietButton}>
                          {row.active ? "Deactivate" : "Activate"}
                        </button>
                      </form>
                      <Link
                        href={`${withQuery("/admin/promos", { edit: row.id })}#promo-editor`}
                        className="font-body text-label-sm uppercase tracking-wider text-primary"
                      >
                        {open ? "Editing" : "Edit"}
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DeskTable>
      )}
    </div>
  );
}

function EditorHeading({ title, closeHref }: { title: string; closeHref: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-display text-headline-sm text-primary">{title}</h2>
      <Link href={closeHref} className="font-body text-label-sm uppercase tracking-wider text-primary">
        Close
      </Link>
    </div>
  );
}

function PromoForm({ promo }: { promo?: PromoRow }) {
  const isFixed = promo?.discount_type === "fixed";
  const discountDefault =
    promo == null
      ? ""
      : isFixed
        ? paiseToRupeesInput(promo.discount_value)
        : String(promo.discount_value);

  return (
    <form action={promo ? updatePromoCode : createPromoCode} className="grid gap-4 md:grid-cols-2">
      {promo ? <input type="hidden" name="id" value={promo.id} /> : null}

      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Code
        <input
          name="code"
          required
          defaultValue={promo?.code ?? ""}
          placeholder="WELCOME15"
          pattern="[A-Za-z0-9][A-Za-z0-9_-]{1,63}"
          title="2–64 characters: letters, numbers, underscore, or hyphen"
          className={fieldClass}
        />
        <span className="font-body text-body normal-case tracking-normal text-on-surface-variant">
          Saved uppercase. Letters, numbers, underscore, or hyphen.
        </span>
      </label>

      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Discount type
        <select
          name="discount_type"
          required
          defaultValue={promo?.discount_type ?? "percent"}
          className={fieldClass}
        >
          <option value="percent">Percent</option>
          <option value="fixed">Fixed (rupees)</option>
        </select>
      </label>

      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Discount value
        <input
          name="discount_value"
          required
          inputMode="decimal"
          defaultValue={discountDefault}
          placeholder={isFixed ? "100.00" : "15"}
          className={fieldClass}
        />
        <span className="font-body text-body normal-case tracking-normal text-on-surface-variant">
          Percent: whole number 1–100. Fixed: rupees (same as formulations).
        </span>
      </label>

      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Min subtotal (rupees)
        <input
          name="min_subtotal"
          inputMode="decimal"
          defaultValue={promo ? paiseToRupeesInput(promo.min_subtotal_paise) : "0"}
          placeholder="0"
          className={fieldClass}
        />
        <span className="font-body text-body normal-case tracking-normal text-on-surface-variant">
          Bag merchandise must reach this amount before the code applies. Default 0.
        </span>
      </label>

      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Max uses
        <input
          name="max_uses"
          inputMode="numeric"
          defaultValue={promo?.max_uses != null ? String(promo.max_uses) : ""}
          placeholder="Unlimited"
          className={fieldClass}
        />
        <span className="font-body text-body normal-case tracking-normal text-on-surface-variant">
          Leave blank for unlimited total redemptions.
        </span>
      </label>

      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Per-customer limit
        <input
          name="per_user_limit"
          inputMode="numeric"
          defaultValue={promo?.per_user_limit != null ? String(promo.per_user_limit) : ""}
          placeholder="Unlimited"
          className={fieldClass}
        />
        <span className="font-body text-body normal-case tracking-normal text-on-surface-variant">
          Leave blank for no per-customer cap.
        </span>
      </label>

      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Starts at (IST)
        <input
          name="starts_at"
          type="datetime-local"
          defaultValue={toDatetimeLocalValue(promo?.starts_at)}
          className={fieldClass}
        />
      </label>

      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Ends at (IST)
        <input
          name="ends_at"
          type="datetime-local"
          defaultValue={toDatetimeLocalValue(promo?.ends_at)}
          className={fieldClass}
        />
        <span className="font-body text-body normal-case tracking-normal text-on-surface-variant">
          Optional. End must be after start when both are set.
        </span>
      </label>

      <label className="flex items-center gap-2 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2">
        <input
          type="checkbox"
          name="active"
          defaultChecked={promo?.active ?? true}
          className="size-4 rounded-[0.125rem] border-outline-variant"
        />
        Active
      </label>

      <div className="md:col-span-2">
        <button type="submit" className={primaryButton}>
          {promo ? "Save promo" : "Create promo"}
        </button>
      </div>
    </form>
  );
}
