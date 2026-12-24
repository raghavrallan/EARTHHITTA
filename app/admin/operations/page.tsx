import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { deleteOrphanMedia } from "@/app/admin/actions";
import { canQueueShipment } from "@/app/admin/desk";
import { queueShipment, saveWeight } from "@/app/admin/operations/actions";
import { retryFailedJob, runJobsNow } from "@/app/admin/operations/job-actions";
import { parseAdminOrderId } from "@/app/admin/orders/detail";
import { DeskNotice, DeskTable, MetricCard, deskCell, deskHead, EmptyNote, LowMark } from "@/app/admin/desk-ui";
import { FormulationDialog, type FormulationDraft } from "@/components/admin/formulation-dialog";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { RouteLoading } from "@/components/storefront/route-loading";
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { orderRowActionLabel } from "@/lib/orphan-media";
import { formatOrphanBytes, loadOrphanMediaScan } from "@/lib/orphan-media-scan";
import { createClient } from "@/lib/supabase/server";

interface CollectionOption {
  id: string;
  name: string;
}

interface DeliveryOrder {
  id: string;
  full_name: string;
  city: string;
  postal_code: string;
  total_cents: number;
  payment_status: string;
  phone: string | null;
  status: string;
}

interface JobRow {
  id: string;
  kind: string;
  status: string;
  attempts: number;
  last_error: string | null;
  payload: { orderId?: string } | null;
}

function jobOrderId(payload: JobRow["payload"]): string | null {
  const orderId = payload?.orderId;
  if (typeof orderId !== "string") {
    return null;
  }
  return parseAdminOrderId(orderId);
}

function formatJobTimestamp(value: string | null | undefined): string {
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

export default function OperationsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading label="Operations" />}>
      <Operations searchParams={searchParams} />
    </Suspense>
  );
}

async function Operations({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  await connection();
  await requireAdmin();
  const { notice } = await searchParams;
  const supabase = await createClient();
  const dayAgo = new Date(new Date().getTime() - 24 * 60 * 60 * 1000).toISOString();
  const [
    products,
    collectionsResult,
    orders,
    jobs,
    settings,
    failedCountResult,
    recentFailedCountResult,
    queuedCountResult,
    runningCountResult,
    latestFailureResult,
    latestRunResult,
  ] = await Promise.all([
    supabase.from("products").select("*").order("name"),
    supabase.from("collections").select("id, name").order("sort_order"),
    supabase
      .from("orders")
      .select("id, full_name, city, postal_code, total_cents, payment_status, phone, status, created_at")
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("ops_jobs")
      .select("id, kind, status, attempts, last_error, payload, created_at")
      .order("created_at", { ascending: false })
      .limit(12),
    supabase.from("store_settings").select("currency, low_stock_threshold").eq("id", 1).single(),
    supabase.from("ops_jobs").select("id", { count: "exact", head: true }).eq("status", "failed"),
    supabase
      .from("ops_jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", "failed")
      .gte("created_at", dayAgo),
    supabase.from("ops_jobs").select("id", { count: "exact", head: true }).eq("status", "queued"),
    supabase.from("ops_jobs").select("id", { count: "exact", head: true }).eq("status", "running"),
    supabase
      .from("ops_jobs")
      .select("created_at, locked_at")
      .eq("status", "failed")
      .order("locked_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("ops_jobs")
      .select("locked_at")
      .not("locked_at", "is", null)
      .order("locked_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const error =
    products.error ??
    collectionsResult.error ??
    orders.error ??
    jobs.error ??
    settings.error ??
    failedCountResult.error ??
    recentFailedCountResult.error ??
    queuedCountResult.error ??
    runningCountResult.error ??
    latestFailureResult.error ??
    latestRunResult.error;
  if (error) {
    console.error("[admin/operations]", error.message);
    throw new Error("The delivery desk could not load.");
  }
  const threshold = settings.data?.low_stock_threshold ?? 8;
  const inventory = (products.data ?? []) as FormulationDraft[];
  const collections = (collectionsResult.data ?? []) as CollectionOption[];
  const queue = (orders.data ?? []) as DeliveryOrder[];
  const jobRows = (jobs.data ?? []) as JobRow[];
  const failedCount = failedCountResult.count ?? 0;
  const recentFailedCount = recentFailedCountResult.count ?? 0;
  const queuedCount = queuedCountResult.count ?? 0;
  const runningCount = runningCountResult.count ?? 0;
  const latestFailureAt =
    latestFailureResult.data?.locked_at ?? latestFailureResult.data?.created_at ?? null;
  const latestRunAt = latestRunResult.data?.locked_at ?? null;
  const orphanScan = await loadOrphanMediaScan();

  return (
    <div className="flex flex-col gap-10">
      <header>
        <p className="max-w-2xl font-body text-body text-on-surface-variant">
          Inventory weights, unpaid orders, and the job queue. Prices are rupees. Checkout records an order
          without a charge until the Razorpay keys are set. Currency now: {settings.data?.currency ?? "unknown"}.
        </p>
        <DeskNotice notice={notice} className="mt-3" />
      </header>

      <section className="flex flex-col gap-3" aria-label="Ops diagnostics">
        <h2 className="font-display text-headline-sm text-primary">Ops diagnostics</h2>
        <p className="max-w-2xl font-body text-body text-on-surface-variant">
          Read-only job queue health. Counts and timestamps only — no secrets, env values, or stack traces.
        </p>
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <MetricCard
            label="Failed (open)"
            value={String(failedCount)}
            detail={`${recentFailedCount} failed in the last 24 hours`}
          />
          <MetricCard label="Queued" value={String(queuedCount)} />
          <MetricCard label="Running" value={String(runningCount)} />
          <MetricCard label="Latest failure" value={formatJobTimestamp(latestFailureAt)} />
          <MetricCard label="Latest run" value={formatJobTimestamp(latestRunAt)} detail="From last claim lock" />
        </dl>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-headline-sm text-primary">Inventory</h2>
          <FormulationDialog collections={collections} returnTo="/admin/operations" trigger="New formulation" />
        </div>
        <ul className="flex flex-col gap-4 md:hidden">
          {inventory.map((product) => (
            <li
              key={product.id}
              className="rounded-2xl border border-outline-variant/70 bg-surface-low p-4"
            >
              <p className="font-display text-title text-primary">
                {product.name}
                {product.published ? "" : <span className="text-on-surface-variant"> · hidden</span>}
              </p>
              <p className="mt-2 font-body text-body tabular-nums text-on-surface">
                Stock {product.stock}
                {product.stock <= threshold ? <LowMark /> : null}
              </p>
              <form action={saveWeight} className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <input type="hidden" name="productId" value={product.id} />
                <input
                  name="weightGrams"
                  type="number"
                  min={1}
                  max={20000}
                  defaultValue={product.weight_grams}
                  aria-label={`${product.name} weight in grams`}
                  className="w-full max-w-[10rem] border border-outline-variant bg-surface px-2 py-2 font-body text-body text-on-surface"
                />
                <button className={quietButton} aria-label={`Save grams for ${product.name}`}>
                  Save grams
                </button>
              </form>
              <div className="mt-3">
                <FormulationDialog
                  product={product}
                  collections={collections}
                  returnTo="/admin/operations"
                  trigger="Edit"
                />
              </div>
            </li>
          ))}
        </ul>
        <div className="hidden md:block">
          <DeskTable className="min-w-[48rem]">
            <thead>
              <tr>
                <th scope="col" className={deskHead}>Formulation</th>
                <th scope="col" className={deskHead}>Stock</th>
                <th scope="col" className={deskHead}>Weight</th>
                <th scope="col" className={deskHead}>Manage</th>
              </tr>
            </thead>
            <tbody>
              {inventory.map((product) => (
                <tr key={product.id}>
                  <td className={deskCell}>
                    {product.name}
                    {product.published ? "" : <span className="text-on-surface-variant"> · hidden</span>}
                  </td>
                  <td className={deskCell}>
                    {product.stock}
                    {product.stock <= threshold ? <LowMark /> : null}
                  </td>
                  <td className={deskCell}>
                    <form action={saveWeight} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="productId" value={product.id} />
                      <input
                        name="weightGrams"
                        type="number"
                        min={1}
                        max={20000}
                        defaultValue={product.weight_grams}
                        aria-label={`${product.name} weight in grams`}
                        className="w-24 border border-outline-variant bg-surface px-2 py-2 font-body text-body text-on-surface"
                      />
                      <button className={quietButton} aria-label={`Save grams for ${product.name}`}>
                        Save grams
                      </button>
                    </form>
                  </td>
                  <td className={deskCell}>
                    <FormulationDialog
                      product={product}
                      collections={collections}
                      returnTo="/admin/operations"
                      trigger="Edit"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </DeskTable>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-headline-sm text-primary">Delivery queue</h2>
        {queue.length === 0 ? (
          <EmptyNote>No orders.</EmptyNote>
        ) : (
          <>
            <ul className="flex flex-col gap-4 md:hidden">
              {queue.map((order) => {
                const allowQueue = canQueueShipment(order);
                const shortId = order.id.slice(0, 8);
                return (
                  <li
                    key={order.id}
                    className="rounded-2xl border border-outline-variant/70 bg-surface-low p-4"
                  >
                    <p className="font-display text-title text-primary">{order.full_name}</p>
                    <p className="mt-1 font-body text-body text-on-surface-variant">
                      {order.city} {order.postal_code} · {order.status} · {order.payment_status}
                    </p>
                    <p className="mt-1 font-body text-body tabular-nums text-on-surface">
                      {formatMoney(order.total_cents)}
                    </p>
                    <div className="mt-3">
                      {allowQueue ? (
                        <form action={queueShipment} className="flex flex-col gap-2">
                          <input type="hidden" name="orderId" value={order.id} />
                          <input
                            name="phone"
                            defaultValue={order.phone ?? ""}
                            placeholder="Phone"
                            aria-label={`Phone for ${order.full_name} delivery ${shortId}`}
                            className="w-full border border-outline-variant bg-surface px-2 py-2 font-body text-body text-on-surface"
                          />
                          <ConfirmSubmit
                            label="Queue shipment"
                            ariaLabel={orderRowActionLabel("Queue shipment for", shortId)}
                            message={`Queue Shiprocket for ${order.full_name}'s paid order ${shortId}?`}
                            className={quietButton}
                          />
                        </form>
                      ) : (
                        <span className="font-body text-body text-on-surface-variant">
                          Placed and paid only
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="hidden md:block">
              <DeskTable className="min-w-[48rem]">
                <thead>
                  <tr>
                    <th scope="col" className={deskHead}>Name</th>
                    <th scope="col" className={deskHead}>Place</th>
                    <th scope="col" className={deskHead}>Status</th>
                    <th scope="col" className={deskHead}>Payment</th>
                    <th scope="col" className={deskHead}>Total</th>
                    <th scope="col" className={deskHead}>Queue</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.map((order) => {
                    const allowQueue = canQueueShipment(order);
                    const shortId = order.id.slice(0, 8);
                    return (
                      <tr key={order.id}>
                        <td className={deskCell}>{order.full_name}</td>
                        <td className={deskCell}>
                          {order.city} {order.postal_code}
                        </td>
                        <td className={deskCell}>{order.status}</td>
                        <td className={deskCell}>{order.payment_status}</td>
                        <td className={`${deskCell} tabular-nums`}>{formatMoney(order.total_cents)}</td>
                        <td className={deskCell}>
                          {allowQueue ? (
                            <form action={queueShipment} className="flex flex-wrap items-center gap-2">
                              <input type="hidden" name="orderId" value={order.id} />
                              <input
                                name="phone"
                                defaultValue={order.phone ?? ""}
                                placeholder="Phone"
                                aria-label={`Phone for ${order.full_name} delivery ${shortId}`}
                                className="w-40 border border-outline-variant bg-surface px-2 py-2 font-body text-body text-on-surface"
                              />
                              <ConfirmSubmit
                                label="Queue shipment"
                                ariaLabel={orderRowActionLabel("Queue shipment for", shortId)}
                                message={`Queue Shiprocket for ${order.full_name}'s paid order ${shortId}?`}
                                className={quietButton}
                              />
                            </form>
                          ) : (
                            <span className="text-on-surface-variant">Placed and paid only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </DeskTable>
            </div>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-headline-sm text-primary">Jobs</h2>
          <form action={runJobsNow}>
            <ConfirmSubmit
              label="Run now"
              message="Claim up to 10 ready ops jobs and run them now?"
              className={quietButton}
            />
          </form>
        </div>
        {jobRows.length === 0 ? (
          <EmptyNote>No jobs yet.</EmptyNote>
        ) : (
          <>
            <ul className="flex flex-col gap-4 md:hidden">
              {jobRows.map((job) => {
                const orderId = jobOrderId(job.payload);
                const shortOrder = orderId ? orderId.slice(0, 8) : null;
                return (
                  <li
                    key={job.id}
                    className="rounded-2xl border border-outline-variant/70 bg-surface-low p-4"
                  >
                    <p className="font-display text-title text-primary">{job.kind}</p>
                    <p className="mt-1 font-body text-body text-on-surface-variant">
                      {orderId ? (
                        <Link href={`/admin/orders/${orderId}`} className="underline underline-offset-2">
                          Order {shortOrder}
                        </Link>
                      ) : (
                        "No order"
                      )}{" "}
                      · {job.status} · attempts {job.attempts}
                    </p>
                    <p className="mt-1 font-body text-body text-on-surface">{job.last_error ?? "—"}</p>
                    {job.status === "failed" ? (
                      <form action={retryFailedJob} className="mt-3">
                        <input type="hidden" name="jobId" value={job.id} />
                        <ConfirmSubmit
                          label="Retry"
                          ariaLabel={`Retry failed ${job.kind}${shortOrder ? ` for order ${shortOrder}` : ""}`}
                          message={`Re-queue failed ${job.kind}${shortOrder ? ` for order ${shortOrder}` : ""}?`}
                          className={quietButton}
                        />
                      </form>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <div className="hidden md:block">
              <DeskTable className="min-w-[48rem]">
                <thead>
                  <tr>
                    <th scope="col" className={deskHead}>Kind</th>
                    <th scope="col" className={deskHead}>Order</th>
                    <th scope="col" className={deskHead}>Status</th>
                    <th scope="col" className={deskHead}>Attempts</th>
                    <th scope="col" className={deskHead}>Last error</th>
                    <th scope="col" className={deskHead}>Retry</th>
                  </tr>
                </thead>
                <tbody>
                  {jobRows.map((job) => {
                    const orderId = jobOrderId(job.payload);
                    const shortOrder = orderId ? orderId.slice(0, 8) : null;
                    return (
                      <tr key={job.id}>
                        <td className={deskCell}>{job.kind}</td>
                        <td className={deskCell}>
                          {orderId ? (
                            <Link href={`/admin/orders/${orderId}`} className="underline underline-offset-2">
                              {shortOrder}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className={deskCell}>{job.status}</td>
                        <td className={deskCell}>{job.attempts}</td>
                        <td className={deskCell}>{job.last_error ?? "—"}</td>
                        <td className={deskCell}>
                          {job.status === "failed" ? (
                            <form action={retryFailedJob}>
                              <input type="hidden" name="jobId" value={job.id} />
                              <ConfirmSubmit
                                label="Retry"
                                ariaLabel={`Retry failed ${job.kind}${shortOrder ? ` for order ${shortOrder}` : ""}`}
                                message={`Re-queue failed ${job.kind}${shortOrder ? ` for order ${shortOrder}` : ""}?`}
                                className={quietButton}
                              />
                            </form>
                          ) : (
                            <span className="text-on-surface-variant">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </DeskTable>
            </div>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label="Orphan media cleanup">
        <h2 className="font-display text-headline-sm text-primary">Orphan media cleanup</h2>
        <p className="max-w-2xl font-body text-body text-on-surface-variant">
          Lists unreferenced objects under <code className="font-body">products/</code> and{" "}
          <code className="font-body">journal/</code> in the <code className="font-body">product-images</code>{" "}
          bucket. Delete only after confirm; paths still referenced by products, galleries, journal, editorial, or
          collections are never removed.
        </p>
        {!orphanScan.ok ? (
          <EmptyNote>{orphanScan.notice}</EmptyNote>
        ) : orphanScan.orphans.length === 0 ? (
          <EmptyNote>No orphan images under products/ or journal/.</EmptyNote>
        ) : (
          <form action={deleteOrphanMedia} className="flex flex-col gap-4">
            <ul className="flex flex-col gap-3">
              {orphanScan.orphans.map((row) => (
                <li
                  key={row.path}
                  className="rounded-2xl border border-outline-variant/70 bg-surface-low p-4"
                >
                  <label className="flex items-start gap-3 font-body text-body text-on-surface">
                    <input
                      type="checkbox"
                      name="path"
                      value={row.path}
                      className="mt-1"
                      aria-label={`Select orphan ${row.path}`}
                    />
                    <span className="min-w-0">
                      <span className="block break-all">{row.path}</span>
                      <span className="mt-1 block text-on-surface-variant">
                        {formatOrphanBytes(row.size)}
                        {row.updatedAt
                          ? ` · ${formatJobTimestamp(row.updatedAt)}`
                          : ""}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <ConfirmSubmit
              label="Delete selected orphans"
              ariaLabel="Delete selected orphan product-images"
              message={`Delete the selected orphan images from product-images? This cannot be undone.`}
              className={quietButton}
            />
          </form>
        )}
      </section>
    </div>
  );
}
