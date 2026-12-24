import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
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
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { DESK_PAGE_SIZE, deskPage, listIsIncomplete, pageRange } from "@/lib/desk-helpers";
import {
  newsletterStatusLabel,
  newsletterSubscriberStatus,
  parseNewsletterStatusFilter,
  type NewsletterStatusFilter,
} from "@/lib/newsletter";
import { createClient } from "@/lib/supabase/server";

interface SubscriberRow {
  id: string;
  email: string;
  created_at: string;
  unsubscribed_at: string | null;
}

const FILTERS: { value: NewsletterStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "unsubscribed", label: "Unsubscribed" },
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

function StatusBadge({ unsubscribedAt }: { unsubscribedAt: string | null }) {
  const status = newsletterSubscriberStatus(unsubscribedAt);
  const label = newsletterStatusLabel(status);
  const tone =
    status === "unsubscribed"
      ? "bg-surface-container text-on-surface-variant"
      : "bg-primary/10 text-primary";
  return (
    <span className={`inline-block rounded-[0.125rem] px-2 py-0.5 font-body text-label-sm ${tone}`}>
      {label}
    </span>
  );
}

export default function AdminNewsletterPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string; q?: string; page?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Newsletter" />}>
      <AdminNewsletter searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminNewsletter({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; status?: string; q?: string; page?: string }>;
}) {
  await connection();
  // Strict admin gate — subscriber emails are PII.
  await requireAdmin();
  const params = await searchParams;
  const statusFilter = parseNewsletterStatusFilter(params.status);
  const query = params.q?.trim() ?? "";
  const page = deskPage(params.page);
  const { from, to } = pageRange(page);
  const supabase = await createClient();

  const [totalResult, activeResult, unsubscribedResult] = await Promise.all([
    supabase.from("newsletter_subscribers").select("id", { count: "exact", head: true }),
    supabase
      .from("newsletter_subscribers")
      .select("id", { count: "exact", head: true })
      .is("unsubscribed_at", null),
    supabase
      .from("newsletter_subscribers")
      .select("id", { count: "exact", head: true })
      .not("unsubscribed_at", "is", null),
  ]);

  if (totalResult.error || activeResult.error || unsubscribedResult.error) {
    console.error("[admin/newsletter] count failed");
    throw new Error("The newsletter list could not be loaded.");
  }

  let listRequest = supabase
    .from("newsletter_subscribers")
    .select("id, email, created_at, unsubscribed_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("email", { ascending: true })
    .range(from, to);

  if (statusFilter === "active") {
    listRequest = listRequest.is("unsubscribed_at", null);
  } else if (statusFilter === "unsubscribed") {
    listRequest = listRequest.not("unsubscribed_at", "is", null);
  }
  if (query) {
    listRequest = listRequest.ilike("email", `%${query.replaceAll("%", "").replaceAll("_", "")}%`);
  }

  const listResult = await listRequest;
  if (listResult.error) {
    console.error("[admin/newsletter]", listResult.error.message);
    throw new Error("The newsletter list could not be loaded.");
  }

  const rows = (listResult.data ?? []) as SubscriberRow[];
  const incomplete = listIsIncomplete(listResult.count, rows.length, page);
  const hasMore = (listResult.count ?? 0) > page * DESK_PAGE_SIZE;
  const exportHref = withQuery("/admin/newsletter/export", {
    status: statusFilter === "all" ? undefined : statusFilter,
    q: query || undefined,
  });
  const listHref = (overrides: { status?: string; q?: string; page?: string }) =>
    withQuery("/admin/newsletter", {
      status: overrides.status ?? (statusFilter === "all" ? undefined : statusFilter),
      q: overrides.q ?? (query || undefined),
      page: overrides.page,
    });

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      <p className="font-body text-body text-on-surface-variant">
        Harvest list subscribers. Export is admin-only and includes email addresses (PII).
      </p>

      <dl className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Total" value={String(totalResult.count ?? 0)} />
        <MetricCard label="Active" value={String(activeResult.count ?? 0)} />
        <MetricCard label="Unsubscribed" value={String(unsubscribedResult.count ?? 0)} />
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
          <Link href="/admin/newsletter" className={quietButton}>
            Clear
          </Link>
        ) : null}
        <a href={exportHref} className={quietButton}>
          Export CSV
        </a>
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
            ? "No subscribers match that filter."
            : "No newsletter subscribers yet."}
        </EmptyNote>
      ) : (
        <DeskTable className="min-w-[48rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                Email
              </th>
              <th scope="col" className={deskHead}>
                Subscribed
              </th>
              <th scope="col" className={deskHead}>
                Status
              </th>
              <th scope="col" className={deskHead}>
                Unsubscribed
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className={deskCell}>{row.email}</td>
                <td className={deskCell}>{formatTimestamp(row.created_at)}</td>
                <td className={deskCell}>
                  <StatusBadge unsubscribedAt={row.unsubscribed_at} />
                </td>
                <td className={deskCell}>{formatTimestamp(row.unsubscribed_at)}</td>
              </tr>
            ))}
          </tbody>
        </DeskTable>
      )}
    </div>
  );
}
