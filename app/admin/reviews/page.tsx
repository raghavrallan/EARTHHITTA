import Link from "next/link";
import { Suspense } from "react";
import { deleteReviewAction } from "@/app/admin/actions";
import { matchesQuery, reviewDeleteConfirm, reviewExcerpt } from "@/app/admin/desk";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote } from "@/app/admin/desk-ui";
import { RouteLoading } from "@/components/storefront/route-loading";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import {
  formatReviewOrderStatus,
  formatReviewPaymentStatus,
  pickReviewOrderContext,
  shortOrderId,
  type ReviewOrderSnapshot,
} from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";

interface DeskReview {
  id: string;
  rating: number;
  body: string;
  created_at: string;
  user_id: string;
  product_id: string;
  products: { name: string } | { name: string }[] | null;
  profiles: { full_name: string } | { full_name: string }[] | null;
}

interface DeskOrderRow {
  id: string;
  status: string;
  payment_status: string;
  user_id: string | null;
  order_items: { product_id: string } | { product_id: string }[] | null;
}

function relatedName(
  value: { name: string } | { name: string }[] | null | undefined,
): string {
  if (!value) {
    return "";
  }
  const row = Array.isArray(value) ? value[0] : value;
  return row?.name ?? "";
}

function relatedReviewer(
  value: { full_name: string } | { full_name: string }[] | null | undefined,
): string {
  if (!value) {
    return "";
  }
  const row = Array.isArray(value) ? value[0] : value;
  return row?.full_name ?? "";
}

function orderItemProductIds(
  value: { product_id: string } | { product_id: string }[] | null | undefined,
): string[] {
  if (!value) {
    return [];
  }
  const rows = Array.isArray(value) ? value : [value];
  return rows.map((row) => row.product_id).filter(Boolean);
}

export default function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <AdminReviews searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminReviews({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_reviews")
    .select("id, rating, body, created_at, user_id, product_id, products(name), profiles(full_name)")
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }

  const deskRows = (data ?? []) as DeskReview[];
  const userIds = [...new Set(deskRows.map((row) => row.user_id).filter(Boolean))];

  const ordersByUser = new Map<string, ReviewOrderSnapshot[]>();
  if (userIds.length > 0) {
    const { data: orderRows, error: orderError } = await supabase
      .from("orders")
      .select("id, status, payment_status, user_id, order_items(product_id)")
      .in("user_id", userIds)
      .order("created_at", { ascending: false });
    if (orderError) {
      throw new Error(orderError.message);
    }
    for (const row of (orderRows ?? []) as DeskOrderRow[]) {
      if (!row.user_id) {
        continue;
      }
      const snapshot: ReviewOrderSnapshot = {
        id: row.id,
        status: row.status,
        payment_status: row.payment_status,
        product_ids: orderItemProductIds(row.order_items),
      };
      const list = ordersByUser.get(row.user_id) ?? [];
      list.push(snapshot);
      ordersByUser.set(row.user_id, list);
    }
  }

  const reviews = deskRows
    .map((row) => {
      const productName = relatedName(row.products) || "Formulation";
      const reviewer = relatedReviewer(row.profiles) || "Customer";
      const context = pickReviewOrderContext(ordersByUser.get(row.user_id) ?? [], row.product_id);
      return {
        id: row.id,
        rating: row.rating,
        body: row.body,
        createdAt: row.created_at,
        productName,
        reviewer,
        orderId: context?.orderId ?? null,
        orderStatus: context ? formatReviewOrderStatus(context.orderStatus) : "—",
        paymentStatus: context ? formatReviewPaymentStatus(context.paymentStatus) : "—",
        verifiedBuyer: context?.verifiedBuyer ?? false,
      };
    })
    .filter((row) =>
      matchesQuery(query, [
        row.productName,
        row.reviewer,
        row.body,
        row.orderId ?? "",
        row.orderStatus,
        row.paymentStatus,
        row.verifiedBuyer ? "verified" : "",
      ]),
    );

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={params.notice} />
      {query ? (
        <p className="font-body text-body text-on-surface-variant">
          Matching “{query}”.{" "}
          <Link href="/admin/reviews" className="text-primary underline-offset-2 hover:underline">
            Clear
          </Link>
        </p>
      ) : null}
      {reviews.length === 0 ? (
        <EmptyNote>{query ? "No reviews match that search." : "No reviews yet."}</EmptyNote>
      ) : (
        <DeskTable className="min-w-[68rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>
                Formulation
              </th>
              <th scope="col" className={deskHead}>
                Rating
              </th>
              <th scope="col" className={deskHead}>
                Review
              </th>
              <th scope="col" className={deskHead}>
                Reviewer
              </th>
              <th scope="col" className={deskHead}>
                Order
              </th>
              <th scope="col" className={deskHead}>
                Status
              </th>
              <th scope="col" className={deskHead}>
                Payment
              </th>
              <th scope="col" className={deskHead}>
                Buyer
              </th>
              <th scope="col" className={deskHead}>
                Date
              </th>
              <th scope="col" className={deskHead}>
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {reviews.map((review) => (
              <tr key={review.id}>
                <td className={deskCell}>{review.productName}</td>
                <td className={`${deskCell} tabular-nums`}>{review.rating}</td>
                <td className={deskCell}>{reviewExcerpt(review.body)}</td>
                <td className={deskCell}>{review.reviewer}</td>
                <td className={deskCell}>
                  {review.orderId ? (
                    <Link
                      href={`/admin/orders/${review.orderId}`}
                      className="font-mono text-primary underline-offset-2 hover:underline"
                      title={review.orderId}
                    >
                      {shortOrderId(review.orderId)}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className={deskCell}>{review.orderStatus}</td>
                <td className={deskCell}>{review.paymentStatus}</td>
                <td className={deskCell}>
                  {review.verifiedBuyer ? (
                    <span className="rounded bg-secondary-container px-2 py-0.5 font-body text-label-sm uppercase tracking-wider text-primary">
                      Verified
                    </span>
                  ) : (
                    <span className="font-body text-label-sm text-on-surface-variant">Unverified</span>
                  )}
                </td>
                <td className={deskCell}>{review.createdAt.slice(0, 10)}</td>
                <td className={deskCell}>
                  <form action={deleteReviewAction}>
                    <input type="hidden" name="reviewId" value={review.id} />
                    <ConfirmSubmit
                      label="Remove"
                      message={reviewDeleteConfirm(review.productName, review.reviewer)}
                      className={quietButton}
                    />
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </DeskTable>
      )}
    </div>
  );
}
