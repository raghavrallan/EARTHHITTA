import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  addCustomerNote,
  deleteCustomerNote,
} from "@/app/admin/customers/[id]/actions";
import { customerPhoneLabel, fetchAllCsvRows, isPaidRevenueOrder, istCalendarDay } from "@/app/admin/desk";
import { DeskNotice, DeskPanel, EmptyNote, MetricCard } from "@/app/admin/desk-ui";
import { formatOrderDate } from "@/components/account/order-card";
import { RouteLoading } from "@/components/storefront/route-loading";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { fieldClass, primaryButton, quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { ordersHrefForCustomer, parseCustomerUuid } from "@/lib/customer-notes";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

interface CustomerProfile {
  id: string;
  email: string;
  full_name: string;
  role: string;
  created_at: string;
}

interface CustomerOrderRow {
  id: string;
  phone: string | null;
  created_at: string;
  status: string;
  payment_status: string;
  total_cents: number;
  returned_at: string | null;
}

interface CustomerNoteRow {
  id: string;
  body: string;
  created_at: string;
  author_id: string | null;
}

const RECENT_ORDERS_LIMIT = 8;

export default function CustomerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Customer" />}>
      <CustomerDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CustomerDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  await connection();
  await requireAdmin();

  const { id: rawId } = await params;
  const customerId = parseCustomerUuid(rawId);
  if (!customerId) {
    notFound();
  }

  const [{ notice }, supabase] = await Promise.all([searchParams, createClient()]);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, created_at")
    .eq("id", customerId)
    .maybeSingle();

  if (profileError) {
    console.error(profileError);
    throw new Error("The customer could not load.");
  }
  if (!profile) {
    notFound();
  }

  const person = profile as CustomerProfile;

  const [ordersResult, notesResult] = await Promise.all([
    fetchAllCsvRows<CustomerOrderRow>((from, to) =>
      supabase
        .from("orders")
        .select("id, phone, created_at, status, payment_status, total_cents, returned_at")
        .eq("user_id", customerId)
        .order("created_at", { ascending: false })
        .range(from, to),
    ),
    supabase
      .from("customer_notes")
      .select("id, body, created_at, author_id")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false }),
  ]);

  if (ordersResult.error) {
    console.error(ordersResult.error);
    throw new Error("The customer orders could not load.");
  }
  if (notesResult.error) {
    console.error(notesResult.error);
    throw new Error("The customer notes could not load.");
  }

  const orders = ordersResult.data;
  const recentOrders = orders.slice(0, RECENT_ORDERS_LIMIT);
  const notes = (notesResult.data ?? []) as CustomerNoteRow[];

  const nonCancelled = orders.filter((order) => order.status !== "cancelled");
  const paid = orders.filter(isPaidRevenueOrder);
  const spentCents = paid.reduce((sum, order) => sum + order.total_cents, 0);
  const latestPhone = orders.find((order) => order.phone?.trim())?.phone ?? null;
  const phoneLabel = customerPhoneLabel({
    hasOrder: orders.length > 0,
    phone: latestPhone,
    lastOrder: orders[0] ? (istCalendarDay(orders[0].created_at) || orders[0].created_at.slice(0, 10)) : null,
    orderCount: nonCancelled.length,
    spentCents,
  });
  const ordersHref = ordersHrefForCustomer(person.email);
  const joinedLabel = formatOrderDate(person.created_at);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/customers" className={quietButton}>
          Back to customers
        </Link>
        <Link href={ordersHref} className={primaryButton}>
          View orders
        </Link>
      </div>

      <DeskNotice notice={notice} />

      <DeskPanel>
        <p className="font-body text-label uppercase text-secondary">Customer</p>
        <h1 className="mt-2 font-display text-headline-sm text-primary">
          {person.full_name || "Unnamed"}
        </h1>
        <p className="mt-2 font-body text-body text-on-surface">{person.email}</p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="font-body text-label-sm uppercase tracking-wider text-secondary">Phone</dt>
            <dd className="mt-1 font-body text-body text-on-surface">{phoneLabel}</dd>
          </div>
          <div>
            <dt className="font-body text-label-sm uppercase tracking-wider text-secondary">Role</dt>
            <dd className="mt-1 font-body text-body text-on-surface">{person.role}</dd>
          </div>
          <div>
            <dt className="font-body text-label-sm uppercase tracking-wider text-secondary">Joined</dt>
            <dd className="mt-1 font-body text-body text-on-surface">{joinedLabel}</dd>
          </div>
          <div>
            <dt className="font-body text-label-sm uppercase tracking-wider text-secondary">Account id</dt>
            <dd className="mt-1 break-all font-body text-label-sm text-on-surface-variant">{person.id}</dd>
          </div>
        </dl>
      </DeskPanel>

      <dl className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Checkouts" value={String(nonCancelled.length)} detail="Non-cancelled" />
        <MetricCard label="Paid spend" value={formatMoney(spentCents)} detail="Paid, non-returned" />
        <MetricCard
          label="Last order"
          value={orders[0] ? formatOrderDate(orders[0].created_at) : "—"}
          detail={orders.length === 0 ? "No orders yet" : undefined}
        />
      </dl>

      <DeskPanel>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="font-display text-headline-sm text-primary">Recent orders</h2>
            <p className="mt-1 font-body text-body text-on-surface-variant">
              Newest first. Open the full filtered list on the orders desk.
            </p>
          </div>
          <Link href={ordersHref} className="font-body text-body text-primary underline-offset-2 hover:underline">
            All orders for this email
          </Link>
        </div>
        {recentOrders.length === 0 ? (
          <EmptyNote className="mt-4">No orders yet for this account.</EmptyNote>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {recentOrders.map((order) => (
              <li
                key={order.id}
                className="flex flex-wrap items-baseline justify-between gap-2 border-t border-outline-variant/60 pt-3 first:border-t-0 first:pt-0"
              >
                <div>
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="font-body text-title text-primary underline-offset-2 hover:underline"
                  >
                    {formatOrderDate(order.created_at)}
                  </Link>
                  <p className="mt-1 font-body text-label-sm uppercase text-on-surface-variant">
                    {order.status}
                    {order.payment_status ? ` · ${order.payment_status}` : ""}
                    {order.returned_at ? " · returned" : ""}
                  </p>
                </div>
                <p className="font-body text-title tabular-nums text-primary">
                  {formatMoney(order.total_cents)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </DeskPanel>

      <DeskPanel id="internal-notes">
        <h2 className="font-display text-headline-sm text-primary">Internal notes</h2>
        <p className="mt-2 font-body text-body text-on-surface-variant">
          Admin-only. These notes are never shown to the customer. Use them for delivery
          preferences, allergies, or call-before notes — not for refunds (those live on the order).
        </p>

        <form
          key={`add-note-${notes.length}-${notice ?? ""}`}
          action={addCustomerNote}
          className="mt-4 flex flex-col gap-3"
        >
          <input type="hidden" name="customerId" value={person.id} />
          <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
            Add note
            <textarea
              className={`${fieldClass} min-h-24`}
              name="body"
              required
              maxLength={2000}
              placeholder="e.g. Call before delivery · allergic to sesame"
            />
          </label>
          <button type="submit" className={`${primaryButton} self-start`}>
            Save note
          </button>
        </form>

        {notes.length === 0 ? (
          <EmptyNote className="mt-5">No internal notes yet.</EmptyNote>
        ) : (
          <ul className="mt-5 flex flex-col gap-3">
            {notes.map((entry) => (
              <li key={entry.id} className="border-t border-outline-variant/60 pt-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-body text-label-sm uppercase text-on-surface-variant">
                    {formatOrderDate(entry.created_at)}
                  </p>
                  <form action={deleteCustomerNote}>
                    <input type="hidden" name="customerId" value={person.id} />
                    <input type="hidden" name="noteId" value={entry.id} />
                    <ConfirmSubmit
                      label="Remove"
                      message="Remove this internal note? This cannot be undone."
                      className={quietButton}
                    />
                  </form>
                </div>
                <p className="mt-1 whitespace-pre-wrap font-body text-body text-on-surface">{entry.body}</p>
              </li>
            ))}
          </ul>
        )}
      </DeskPanel>
    </div>
  );
}
