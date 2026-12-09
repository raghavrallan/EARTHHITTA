import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";

function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

async function expireOrders() {
  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase.rpc("expire_stale_orders");
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    const expiredCount = data?.[0]?.expired_count ?? 0;
    return NextResponse.json({ expired_count: expiredCount });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Expiry did not run.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return expireOrders();
}

export async function POST(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return expireOrders();
}
