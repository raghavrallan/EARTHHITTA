import Link from "next/link";
import { Suspense } from "react";
import { setRole } from "@/app/admin/actions";
import { customerOrderStats, customerPhoneLabel, roleChangeAllowed, withQuery } from "@/app/admin/desk";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote, IncompleteNote } from "@/app/admin/desk-ui";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { RouteLoading } from "@/components/storefront/route-loading";
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
import { DESK_PAGE_SIZE, deskPage, listIsIncomplete, orIlike, pageRange } from "@/lib/desk-helpers";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

interface Person {
  id: string;
  email: string;
  full_name: string;
  role: string;
  created_at: string;
}

interface CustomerOrder {
  user_id: string;
  phone: string | null;
  created_at: string;
  status: string;
  payment_status: string;
  total_cents: number;
  returned_at: string | null;
}

export default function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; page?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Customers searchParams={searchParams} />
    </Suspense>
  );
}

async function Customers({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; page?: string }>;
}) {
  const admin = await requireAdmin();
  const { notice, q, page: pageParam } = await searchParams;
  const query = q?.trim() ?? "";
  const page = deskPage(pageParam);
  const { from, to } = pageRange(page);
  const supabase = await createClient();
  let peopleRequest = supabase
    .from("profiles")
    .select("id, email, full_name, role, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (query) {
    peopleRequest = peopleRequest.or([orIlike("full_name", query), orIlike("email", query)].join(","));
  }
  const [peopleResult, ordersResult] = await Promise.all([
    peopleRequest,
    supabase
      .from("orders")
      .select("user_id, phone, created_at, status, total_cents, payment_status, returned_at", {
        count: "exact",
      })
      .order("created_at", { ascending: false })
      .range(0, DESK_PAGE_SIZE - 1),
  ]);
  if (peopleResult.error) {
    throw new Error(peopleResult.error.message);
  }
  if (ordersResult.error) {
    throw new Error(ordersResult.error.message);
  }

  const stats = customerOrderStats((ordersResult.data ?? []) as CustomerOrder[]);
  const people = (peopleResult.data ?? []) as Person[];
  const incompletePeople = listIsIncomplete(peopleResult.count, people.length, page);
  const hasMorePeople = (peopleResult.count ?? 0) > page * DESK_PAGE_SIZE;
  const incompleteOrders = listIsIncomplete(ordersResult.count, (ordersResult.data ?? []).length, 1);

  return (
    <div className="flex flex-col gap-6">
      <DeskNotice notice={notice} />
      {query ? (
        <p className="font-body text-body text-on-surface-variant">
          Matching “{query}”.{" "}
          <Link href="/admin/customers" className="text-primary underline-offset-2 hover:underline">
            Clear
          </Link>
        </p>
      ) : null}
      {incompletePeople ? (
        <IncompleteNote
          loaded={people.length}
          total={peopleResult.count}
          page={page}
          prevHref={page > 1 ? withQuery("/admin/customers", { q: query, page: String(page - 1) }) : undefined}
          nextHref={hasMorePeople ? withQuery("/admin/customers", { q: query, page: String(page + 1) }) : undefined}
        />
      ) : null}
      {incompleteOrders ? (
        <IncompleteNote loaded={(ordersResult.data ?? []).length} total={ordersResult.count} page={1} />
      ) : null}
      {people.length === 0 ? (
        <EmptyNote>{query ? "No accounts match that search. A filter or search is active." : "No accounts yet."}</EmptyNote>
      ) : (
        <DeskTable className="min-w-[56rem]">
          <thead>
            <tr>
              <th scope="col" className={deskHead}>Name</th>
              <th scope="col" className={deskHead}>Email</th>
              <th scope="col" className={deskHead}>Phone</th>
              <th scope="col" className={deskHead}>Checkouts</th>
              <th scope="col" className={deskHead}>Paid spend</th>
              <th scope="col" className={deskHead}>Last order</th>
              <th scope="col" className={deskHead}>Role</th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => {
              const row = stats.get(person.id);
              return (
                <tr key={person.id}>
                  <td className={deskCell}>
                    <Link
                      href={`/admin/customers/${person.id}`}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {person.full_name || "Unnamed"}
                    </Link>
                  </td>
                  <td className={deskCell}>{person.email}</td>
                  <td className={deskCell}>{customerPhoneLabel(row)}</td>
                  <td className={`${deskCell} tabular-nums`}>{row?.orderCount ?? 0}</td>
                  <td className={`${deskCell} tabular-nums`}>{formatMoney(row?.spentCents ?? 0)}</td>
                  <td className={deskCell}>{row?.lastOrder ?? "—"}</td>
                  <td className={deskCell}>
                    <div className="flex flex-wrap items-center gap-3">
                      <span>{person.role}</span>
                      {roleChangeAllowed(admin.id, person.id) ? (
                        <form action={setRole}>
                          <input type="hidden" name="userId" value={person.id} />
                          <input type="hidden" name="role" value={person.role === "admin" ? "customer" : "admin"} />
                          <ConfirmSubmit
                            label={person.role === "admin" ? "Make customer" : "Make admin"}
                            message={
                              person.role === "admin"
                                ? `Make ${person.full_name || person.email} a customer? They will lose desk access.`
                                : `Make ${person.full_name || person.email} an admin? They will be able to change the catalog, orders, and roles.`
                            }
                            className={quietButton}
                          />
                        </form>
                      ) : null}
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

