import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { resendEmailOutbox } from "@/app/admin/email/actions";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote } from "@/app/admin/desk-ui";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { RouteLoading } from "@/components/storefront/route-loading";
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import {
  emailOutboxStatusFilterToDb,
  emailOutboxStatusLabel,
  parseEmailOutboxStatusFilter,
  type EmailOutboxStatusFilter,
} from "@/lib/email/admin-outbox";
import { createClient } from "@/lib/supabase/server";

interface OutboxRow {
  id: string;
  template: string;
  to_email: string;
  order_id: string | null;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
  run_after: string;
}

function formatOutboxTimestamp(value: string | null | undefined): string {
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

const FILTERS: { value: EmailOutboxStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "queued", label: "Queued" },
  { value: "sending", label: "Sending" },
  { value: "sent", label: "Sent" },
  { value: "failed", label: "Failed" },
];

export default function AdminEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Email" />}>
      <AdminEmail searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminEmail({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string }>;
}) {
  await connection();
  // Strict admin gate — PII recipient list must never reach anon or customers.
  await requireAdmin();
  const params = await searchParams;
  const statusFilter = parseEmailOutboxStatusFilter(params.status);
  const dbStatus = emailOutboxStatusFilterToDb(statusFilter);
  const supabase = await createClient();

  let query = supabase
    .from("email_outbox")
    .select("id, template, to_email, order_id, status, attempts, last_error, created_at, run_after")
    .order("created_at", { ascending: false })
    .limit(100);

  if (dbStatus) {
    query = query.eq("status", dbStatus);
  }

  const { data, error } = await query;
  if (error) {
    console.error("[admin/email]", error.message);
    throw new Error("The email outbox could not be loaded.");
  }

  const rows = (data ?? []) as OutboxRow[];

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <p className="font-body text-body text-on-surface-variant">
        Transactional outbox. Resend inserts a new row with a new idempotency key; the original stays for audit.
      </p>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="font-body text-label-sm uppercase tracking-wider text-primary">
          Status
          <select
            name="status"
            defaultValue={statusFilter === "all" ? "all" : statusFilter}
            className="ml-2 block rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2 font-body text-body"
          >
            {FILTERS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <button className={quietButton}>Filter</button>
        {statusFilter !== "all" ? (
          <Link href="/admin/email" className={quietButton}>
            Clear
          </Link>
        ) : null}
      </form>
      {rows.length === 0 ? (
        <EmptyNote>
          {statusFilter === "all" ? "No outbox rows yet." : `No ${emailOutboxStatusLabel(dbStatus ?? "")} rows.`}
        </EmptyNote>
      ) : (
        <DeskTable className="min-w-[72rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                Status
              </th>
              <th scope="col" className={deskHead}>
                Template
              </th>
              <th scope="col" className={deskHead}>
                Recipient
              </th>
              <th scope="col" className={deskHead}>
                Order
              </th>
              <th scope="col" className={deskHead}>
                Attempts
              </th>
              <th scope="col" className={deskHead}>
                Last error
              </th>
              <th scope="col" className={deskHead}>
                Created
              </th>
              <th scope="col" className={deskHead}>
                Run after
              </th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Resend</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className={deskCell}>{emailOutboxStatusLabel(row.status)}</td>
                <td className={deskCell}>
                  <code className="font-body text-label-sm">{row.template}</code>
                </td>
                <td className={deskCell}>{row.to_email}</td>
                <td className={deskCell}>
                  {row.order_id ? (
                    <Link
                      href={`/admin/orders/${row.order_id}`}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      Open
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className={`${deskCell} tabular-nums`}>{row.attempts}</td>
                <td className={deskCell}>
                  <span className="line-clamp-2 max-w-[16rem]">{row.last_error ?? "—"}</span>
                </td>
                <td className={deskCell}>{formatOutboxTimestamp(row.created_at)}</td>
                <td className={deskCell}>{formatOutboxTimestamp(row.run_after)}</td>
                <td className={deskCell}>
                  <form action={resendEmailOutbox}>
                    <input type="hidden" name="outboxId" value={row.id} />
                    {statusFilter !== "all" ? (
                      <input type="hidden" name="status" value={statusFilter} />
                    ) : null}
                    <ConfirmSubmit
                      className={quietButton}
                      label="Resend"
                      message={`Resend ${row.template} to ${row.to_email}? A new outbox row will be queued.`}
                    />
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </DeskTable>
      )}
      {rows.length > 0 ? (
        <p className="font-body text-label-sm text-on-surface-variant">
          Showing up to 100 newest rows
          {statusFilter !== "all" ? ` (${emailOutboxStatusLabel(dbStatus ?? statusFilter)})` : ""}.
        </p>
      ) : null}
    </div>
  );
}
