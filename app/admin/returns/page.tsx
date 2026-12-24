import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  approveReturnRequestAction,
  completeReturnRequestAction,
  rejectReturnRequestAction,
} from "@/app/admin/returns/actions";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote } from "@/app/admin/desk-ui";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { RouteLoading } from "@/components/storefront/route-loading";
import { fieldClass, quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import {
  canApproveReturnRequest,
  canCompleteReturnRequest,
  canRejectReturnRequest,
  parseReturnRequestStatusFilter,
  returnRequestStatusFilterToDb,
  returnRequestStatusLabel,
  type ReturnRequestStatusFilter,
} from "@/lib/returns";
import { createClient } from "@/lib/supabase/server";

interface ReturnQueueRow {
  id: string;
  order_id: string;
  user_id: string;
  reason: string;
  status: string;
  admin_note: string | null;
  created_at: string;
  resolved_at: string | null;
  orders:
    | {
        id: string;
        email: string | null;
        full_name: string | null;
        phone: string | null;
        payment_status: string | null;
        returned_at: string | null;
      }
    | {
        id: string;
        email: string | null;
        full_name: string | null;
        phone: string | null;
        payment_status: string | null;
        returned_at: string | null;
      }[]
    | null;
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

function firstOrder(value: ReturnQueueRow["orders"]) {
  if (!value) {
    return null;
  }
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

const FILTERS: { value: ReturnRequestStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "completed", label: "Completed" },
];

export default function AdminReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Returns" />}>
      <AdminReturns searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminReturns({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string }>;
}) {
  await connection();
  await requireAdmin();
  const params = await searchParams;
  const statusFilter = parseReturnRequestStatusFilter(params.status);
  const dbStatus = returnRequestStatusFilterToDb(statusFilter);
  const supabase = await createClient();

  let query = supabase
    .from("return_requests")
    .select(
      "id, order_id, user_id, reason, status, admin_note, created_at, resolved_at, orders(id, email, full_name, phone, payment_status, returned_at)",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (dbStatus) {
    query = query.eq("status", dbStatus);
  }

  const { data, error } = await query;
  if (error) {
    console.error("[admin/returns]", error.message);
    throw new Error("The return request queue could not be loaded.");
  }

  const rows = (data ?? []) as ReturnQueueRow[];

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <p className="font-body text-body text-on-surface-variant">
        Customer return requests. Completing an approved request calls{" "}
        <code className="font-body text-label-sm">mark_order_returned</code> once to restore stock.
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
          <Link href="/admin/returns" className={quietButton}>
            Clear
          </Link>
        ) : null}
      </form>
      {rows.length === 0 ? (
        <EmptyNote>
          {statusFilter === "all"
            ? "No return requests yet."
            : `No ${returnRequestStatusLabel(dbStatus ?? "")} requests.`}
        </EmptyNote>
      ) : (
        <DeskTable className="min-w-[72rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                Status
              </th>
              <th scope="col" className={deskHead}>
                Order
              </th>
              <th scope="col" className={deskHead}>
                Customer
              </th>
              <th scope="col" className={deskHead}>
                Reason
              </th>
              <th scope="col" className={deskHead}>
                Created
              </th>
              <th scope="col" className={deskHead}>
                Admin note
              </th>
              <th scope="col" className={deskHead}>
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const order = firstOrder(row.orders);
              const statusValue = statusFilter !== "all" ? statusFilter : undefined;
              return (
                <tr key={row.id}>
                  <td className={deskCell}>{returnRequestStatusLabel(row.status)}</td>
                  <td className={deskCell}>
                    <Link
                      href={`/admin/orders/${row.order_id}`}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      Open
                    </Link>
                    {order?.returned_at ? (
                      <p className="mt-1 font-body text-label-sm text-secondary">Order returned</p>
                    ) : null}
                  </td>
                  <td className={deskCell}>
                    <p className="font-body text-body text-on-surface">
                      {order?.full_name?.trim() || "Customer"}
                    </p>
                    <p className="font-body text-label-sm text-on-surface-variant">
                      {order?.email ?? "—"}
                    </p>
                    <p className="font-body text-label-sm text-on-surface-variant">
                      {order?.phone?.trim() || "No phone"}
                    </p>
                  </td>
                  <td className={deskCell}>
                    <span className="line-clamp-3 max-w-[18rem]">{row.reason}</span>
                  </td>
                  <td className={deskCell}>{formatTimestamp(row.created_at)}</td>
                  <td className={deskCell}>
                    <span className="line-clamp-2 max-w-[14rem]">{row.admin_note ?? "—"}</span>
                  </td>
                  <td className={deskCell}>
                    <div className="flex min-w-[14rem] flex-col gap-2">
                      {canApproveReturnRequest(row.status) ? (
                        <form action={approveReturnRequestAction} className="flex flex-col gap-2">
                          <input type="hidden" name="requestId" value={row.id} />
                          {statusValue ? <input type="hidden" name="status" value={statusValue} /> : null}
                          <input
                            name="adminNote"
                            placeholder="Optional note"
                            maxLength={1000}
                            className={fieldClass}
                            aria-label={`Admin note for approving return ${row.id.slice(0, 8)}`}
                          />
                          <ConfirmSubmit
                            className={quietButton}
                            label="Approve"
                            message="Approve this return request?"
                          />
                        </form>
                      ) : null}
                      {canRejectReturnRequest(row.status) ? (
                        <form action={rejectReturnRequestAction} className="flex flex-col gap-2">
                          <input type="hidden" name="requestId" value={row.id} />
                          {statusValue ? <input type="hidden" name="status" value={statusValue} /> : null}
                          <input
                            name="adminNote"
                            placeholder="Optional note"
                            maxLength={1000}
                            className={fieldClass}
                            aria-label={`Admin note for rejecting return ${row.id.slice(0, 8)}`}
                          />
                          <ConfirmSubmit
                            className={quietButton}
                            label="Reject"
                            message="Reject this return request?"
                          />
                        </form>
                      ) : null}
                      {canCompleteReturnRequest(row.status) ? (
                        <form action={completeReturnRequestAction} className="flex flex-col gap-2">
                          <input type="hidden" name="requestId" value={row.id} />
                          {statusValue ? <input type="hidden" name="status" value={statusValue} /> : null}
                          <input
                            name="adminNote"
                            placeholder="Optional note"
                            maxLength={1000}
                            className={fieldClass}
                            aria-label={`Admin note for completing return ${row.id.slice(0, 8)}`}
                          />
                          <ConfirmSubmit
                            className={quietButton}
                            label="Complete"
                            message="Complete this return and restore stock once via mark_order_returned?"
                          />
                        </form>
                      ) : null}
                      {!canApproveReturnRequest(row.status) &&
                      !canRejectReturnRequest(row.status) &&
                      !canCompleteReturnRequest(row.status) ? (
                        <span className="font-body text-label-sm text-on-surface-variant">—</span>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DeskTable>
      )}
      {rows.length > 0 ? (
        <p className="font-body text-label-sm text-on-surface-variant">
          Showing up to 100 newest requests
          {statusFilter !== "all" ? ` (${returnRequestStatusLabel(dbStatus ?? statusFilter)})` : ""}.
        </p>
      ) : null}
    </div>
  );
}
