import Link from "next/link";
import { Suspense } from "react";
import { deleteReviewAction } from "@/app/admin/actions";
import { matchesQuery, reviewDeleteConfirm, reviewExcerpt } from "@/app/admin/desk";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote } from "@/app/admin/desk-ui";
import { RouteLoading } from "@/components/storefront/route-loading";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

interface DeskReview {
  id: string;
  rating: number;
  body: string;
  created_at: string;
  products: { name: string } | { name: string }[] | null;
  profiles: { full_name: string } | { full_name: string }[] | null;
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
    .select("id, rating, body, created_at, products(name), profiles(full_name)")
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }

  const reviews = ((data ?? []) as DeskReview[])
    .map((row) => {
      const productName = relatedName(row.products) || "Formulation";
      const reviewer = relatedReviewer(row.profiles) || "Customer";
      return {
        id: row.id,
        rating: row.rating,
        body: row.body,
        createdAt: row.created_at,
        productName,
        reviewer,
      };
    })
    .filter((row) => matchesQuery(query, [row.productName, row.reviewer, row.body]));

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
        <DeskTable className="min-w-[52rem]">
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
