import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  reopenInquiryAction,
  resolveInquiryAction,
} from "@/app/admin/inquiries/actions";
import { withQuery } from "@/app/admin/desk";
import {
  DeskNotice,
  DeskTable,
  EmptyNote,
  MetricCard,
  deskCell,
  deskHead,
} from "@/app/admin/desk-ui";
import { RouteLoading } from "@/components/storefront/route-loading";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import {
  DESK_PAGE_SIZE,
  deskPage,
  listIsIncomplete,
  orIlike,
  pageRange,
} from "@/lib/desk-helpers";
import {
  inquiryOrderNumberLooksLikeUuid,
  inquiryStatusLabel,
  parseInquiryStatusFilter,
  type InquiryStatusFilter,
} from "@/lib/inquiries";
import { shortOrderId } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";

interface InquiryRow {
  id: string;
  name: string;
  email: string;
  order_number: string | null;
  message: string;
  status: string;
  resolved_at: string | null;
  created_at: string;
}

const FILTERS: { value: InquiryStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "resolved", label: "Resolved" },
];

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

function StatusBadge({ status }: { status: string }) {
  const label = inquiryStatusLabel(status);
  const tone =
    status === "resolved"
      ? "bg-surface-container text-on-surface-variant"
      : "bg-primary/10 text-primary";
  return (
    <span className={`inline-block rounded-[0.125rem] px-2 py-0.5 font-body text-label-sm ${tone}`}>
      {label}
    </span>
  );
}

function OrderRef({ orderNumber }: { orderNumber: string | null }) {
  if (!orderNumber) {
    return <span className="text-on-surface-variant">—</span>;
  }
  if (inquiryOrderNumberLooksLikeUuid(orderNumber)) {
    return (
      <Link
        href={`/admin/orders/${orderNumber}`}
        className="font-body text-body text-primary underline-offset-2 hover:underline"
      >
        {shortOrderId(orderNumber)}
      </Link>
    );
  }
  return <span className="font-body text-body">{orderNumber}</span>;
}

export default function AdminInquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string; q?: string; page?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Inquiries" />}>
      <AdminInquiries searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminInquiries({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string; q?: string; page?: string }>;
}) {
  await connection();
  // Strict admin gate — inquiry rows include name, email, and message (PII).
  await requireAdmin();
  const params = await searchParams;
  const statusFilter = parseInquiryStatusFilter(params.status);
  const query = params.q?.trim() ?? "";
  const page = deskPage(params.page);
  const { from, to } = pageRange(page);
  const supabase = await createClient();

  const [totalResult, openResult, resolvedResult] = await Promise.all([
    supabase.from("inquiries").select("id", { count: "exact", head: true }),
    supabase.from("inquiries").select("id", { count: "exact", head: true }).eq("status", "open"),
    supabase
      .from("inquiries")
      .select("id", { count: "exact", head: true })
      .eq("status", "resolved"),
  ]);

  if (totalResult.error || openResult.error || resolvedResult.error) {
    console.error("[admin/inquiries] count failed");
    throw new Error("The inquiry inbox could not be loaded.");
  }

  let listRequest = supabase
    .from("inquiries")
    .select("id, name, email, order_number, message, status, resolved_at, created_at", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (statusFilter === "open" || statusFilter === "resolved") {
    listRequest = listRequest.eq("status", statusFilter);
  }

  if (query) {
    listRequest = listRequest.or(
      [
        orIlike("name", query),
        orIlike("email", query),
        orIlike("order_number", query),
        orIlike("message", query),
      ].join(","),
    );
  }

  const listResult = await listRequest;
  if (listResult.error) {
    console.error("[admin/inquiries]", listResult.error.message);
    throw new Error("The inquiry inbox could not be loaded.");
  }

  const rows = (listResult.data ?? []) as InquiryRow[];
  const incomplete = listIsIncomplete(listResult.count, rows.length, page);
  const hasMore = (listResult.count ?? 0) > page * DESK_PAGE_SIZE;
  const listHref = (overrides: { status?: string; q?: string; page?: string }) =>
    withQuery("/admin/inquiries", {
      status: overrides.status ?? (statusFilter === "all" ? undefined : statusFilter),
      q: overrides.q ?? (query || undefined),
      page: overrides.page,
    });

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <p className="font-body text-body text-on-surface-variant">
        Messages from the public contact form. Names and emails are PII — keep this desk private.
      </p>

      <dl className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Total" value={String(totalResult.count ?? 0)} />
        <MetricCard label="Open" value={String(openResult.count ?? 0)} />
        <MetricCard label="Resolved" value={String(resolvedResult.count ?? 0)} />
      </dl>

      <div className="flex flex-wrap items-end gap-3">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="font-body text-label-sm uppercase tracking-wider text-primary">
            Status
            <select
              name="status"
              defaultValue={statusFilter}
              className="ml-2 block rounded-[0.125rem] border border-outline-variant bg-surface px-3 py-2 font-body text-body"
            >
              {FILTERS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {query ? <input type="hidden" name="q" value={query} /> : null}
          <button className={quietButton}>Filter</button>
        </form>
        {statusFilter !== "all" || query ? (
          <Link href="/admin/inquiries" className={quietButton}>
            Clear
          </Link>
        ) : null}
      </div>

      {query ? (
        <p className="font-body text-body text-on-surface-variant">
          Matching “{query}”.{" "}
          <Link href={listHref({ q: "" })} className="text-primary underline-offset-2 hover:underline">
            Clear search
          </Link>
        </p>
      ) : null}

      {incomplete ? (
        <p role="status" className="font-body text-body text-on-surface-variant">
          Showing {rows.length} row{rows.length === 1 ? "" : "s"} on page {page}
          {typeof listResult.count === "number" ? ` of ${listResult.count}` : ""}.{" "}
          {page > 1 ? (
            <Link
              href={listHref({ page: page > 2 ? String(page - 1) : undefined })}
              className="text-primary underline-offset-2 hover:underline"
            >
              Previous
            </Link>
          ) : null}
          {page > 1 && hasMore ? " · " : null}
          {hasMore ? (
            <Link
              href={listHref({ page: String(page + 1) })}
              className="text-primary underline-offset-2 hover:underline"
            >
              Next
            </Link>
          ) : null}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <EmptyNote>
          {query || statusFilter !== "all"
            ? "No inquiries match that filter."
            : "No inquiries yet."}
        </EmptyNote>
      ) : (
        <DeskTable className="min-w-[64rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                From
              </th>
              <th scope="col" className={deskHead}>
                Order
              </th>
              <th scope="col" className={deskHead}>
                Message
              </th>
              <th scope="col" className={deskHead}>
                Status
              </th>
              <th scope="col" className={deskHead}>
                Received
              </th>
              <th scope="col" className={deskHead}>
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className={deskCell}>
                  <p className="font-body text-body text-primary">{row.name}</p>
                  <p className="font-body text-label-sm text-on-surface-variant">{row.email}</p>
                </td>
                <td className={deskCell}>
                  <OrderRef orderNumber={row.order_number} />
                </td>
                <td className={`${deskCell} max-w-md whitespace-pre-wrap`}>{row.message}</td>
                <td className={deskCell}>
                  <StatusBadge status={row.status} />
                  {row.resolved_at ? (
                    <p className="mt-1 font-body text-label-sm text-on-surface-variant">
                      {formatTimestamp(row.resolved_at)}
                    </p>
                  ) : null}
                </td>
                <td className={deskCell}>{formatTimestamp(row.created_at)}</td>
                <td className={deskCell}>
                  {row.status === "open" ? (
                    <form action={resolveInquiryAction}>
                      <input type="hidden" name="inquiryId" value={row.id} />
                      {statusFilter !== "all" ? (
                        <input type="hidden" name="status" value={statusFilter} />
                      ) : null}
                      {query ? <input type="hidden" name="q" value={query} /> : null}
                      <ConfirmSubmit
                        className={quietButton}
                        label="Mark resolved"
                        message="Mark this inquiry resolved?"
                      />
                    </form>
                  ) : (
                    <form action={reopenInquiryAction}>
                      <input type="hidden" name="inquiryId" value={row.id} />
                      {statusFilter !== "all" ? (
                        <input type="hidden" name="status" value={statusFilter} />
                      ) : null}
                      {query ? <input type="hidden" name="q" value={query} /> : null}
                      <ConfirmSubmit
                        className={quietButton}
                        label="Reopen"
                        message="Reopen this inquiry?"
                      />
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DeskTable>
      )}
    </div>
  );
}
