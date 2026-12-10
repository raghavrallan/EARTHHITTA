import Link from "next/link";
import { Suspense } from "react";
import { setRole } from "@/app/admin/actions";
import { customerOrderStats, customerPhoneLabel, matchesQuery, roleChangeAllowed } from "@/app/admin/desk";
import { DeskNotice, DeskTable, deskCell, deskHead, EmptyNote } from "@/app/admin/desk-ui";
import { RouteLoading } from "@/components/storefront/route-loading";
import { quietButton } from "@/components/ui/forms";
import { requireAdmin } from "@/lib/auth";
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
}

export default function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string }>;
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
  searchParams: Promise<{ notice?: string; q?: string }>;
}) {
  const admin = await requireAdmin();
  const { notice, q } = await searchParams;
  const supabase = await createClient();
  const [peopleResult, ordersResult] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, role, created_at").order("created_at", { ascending: false }),
    supabase
      .from("orders")
      .select("user_id, phone, created_at, status, payment_status, total_cents")
      .order("created_at", { ascending: false }),
  ]);
  if (peopleResult.error) {
    throw new Error(peopleResult.error.message);
  }
  if (ordersResult.error) {
    throw new Error(ordersResult.error.message);
  }

  const stats = customerOrderStats((ordersResult.data ?? []) as CustomerOrder[]);
  const people = ((peopleResult.data ?? []) as Person[]).filter((person) =>
    matchesQuery(q, [person.full_name, person.email]),
  );
  const query = q?.trim() ?? "";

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
      {people.length === 0 ? (
        <EmptyNote>{query ? "No accounts match that search." : "No accounts yet."}</EmptyNote>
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
                  <td className={deskCell}>{person.full_name || "Unnamed"}</td>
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
                          <button className={quietButton}>{person.role === "admin" ? "Make customer" : "Make admin"}</button>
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

