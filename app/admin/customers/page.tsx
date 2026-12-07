import Link from "next/link";
import { Suspense } from "react";
import { setRole } from "@/app/admin/actions";
import { matchesQuery } from "@/app/admin/desk";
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
  total_cents: number;
}

interface PersonStats {
  hasOrder: boolean;
  phone: string | null;
  lastOrder: string | null;
  orderCount: number;
  spentCents: number;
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
    supabase.from("orders").select("user_id, phone, created_at, status, total_cents").order("created_at", { ascending: false }),
  ]);
  if (peopleResult.error) {
    throw new Error(peopleResult.error.message);
  }
  if (ordersResult.error) {
    throw new Error(ordersResult.error.message);
  }

  const stats = statsFor((ordersResult.data ?? []) as CustomerOrder[]);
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
              <th scope="col" className={deskHead}>Orders</th>
              <th scope="col" className={deskHead}>Spent</th>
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
                  <td className={deskCell}>{phoneLabel(row)}</td>
                  <td className={`${deskCell} tabular-nums`}>{row?.orderCount ?? 0}</td>
                  <td className={`${deskCell} tabular-nums`}>{formatMoney(row?.spentCents ?? 0)}</td>
                  <td className={deskCell}>{row?.lastOrder ?? "—"}</td>
                  <td className={deskCell}>
                    <div className="flex flex-wrap items-center gap-3">
                      <span>{person.role}</span>
                      {person.id !== admin.id ? (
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

function statsFor(orders: CustomerOrder[]): Map<string, PersonStats> {
  const map = new Map<string, PersonStats>();
  const sorted = [...orders].sort((left, right) => right.created_at.localeCompare(left.created_at));
  for (const order of sorted) {
    const current = map.get(order.user_id) ?? {
      hasOrder: false,
      phone: null,
      lastOrder: null,
      orderCount: 0,
      spentCents: 0,
    };
    if (!current.hasOrder) {
      current.hasOrder = true;
      current.phone = order.phone;
      current.lastOrder = order.created_at.slice(0, 10);
    }
    if (order.status !== "cancelled") {
      current.orderCount += 1;
      current.spentCents += order.total_cents;
    }
    map.set(order.user_id, current);
  }
  return map;
}

function phoneLabel(row: PersonStats | undefined): string {
  if (!row?.hasOrder) {
    return "No order";
  }
  const phone = row.phone?.trim();
  return phone ? phone : "No phone";
}
