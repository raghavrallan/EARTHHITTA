import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runOpsJobs } from "@/lib/ops/jobs";

function authorized(header: string | null): boolean {
  const secret = process.env.JOBS_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function POST(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await runOpsJobs();
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Jobs did not run.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
