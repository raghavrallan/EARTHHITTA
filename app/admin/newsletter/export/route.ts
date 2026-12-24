import { fetchAllCsvRows } from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import {
  buildNewsletterCsv,
  parseNewsletterStatusFilter,
  type NewsletterCsvRow,
} from "@/lib/newsletter";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  await requireAdmin();
  const url = new URL(request.url);
  const status = parseNewsletterStatusFilter(url.searchParams.get("status"));
  const q = (url.searchParams.get("q") ?? "").trim();
  const supabase = await createClient();

  const result = await fetchAllCsvRows<NewsletterCsvRow>((rangeFrom, rangeTo) => {
    let requestBuilder = supabase
      .from("newsletter_subscribers")
      .select("email, created_at, unsubscribed_at")
      .order("created_at", { ascending: false })
      .order("email", { ascending: true })
      .range(rangeFrom, rangeTo);
    if (status === "active") {
      requestBuilder = requestBuilder.is("unsubscribed_at", null);
    } else if (status === "unsubscribed") {
      requestBuilder = requestBuilder.not("unsubscribed_at", "is", null);
    }
    if (q) {
      requestBuilder = requestBuilder.ilike("email", `%${q.replaceAll("%", "").replaceAll("_", "")}%`);
    }
    return requestBuilder;
  });

  if (result.error) {
    return new Response("The newsletter export could not be built.", { status: 500 });
  }

  return new Response(buildNewsletterCsv(result.data), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="newsletter-subscribers.csv"',
      "Cache-Control": "no-store",
    },
  });
}
