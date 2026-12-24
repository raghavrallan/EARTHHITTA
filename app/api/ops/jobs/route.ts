import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runOpsJobs } from "@/lib/ops/jobs";

function authorized(header: string | null): boolean {
  const jobsSecret = process.env.JOBS_SECRET;
  const cronSecret = process.env.CRON_SECRET;
  if (!header) return false;
  
  const received = Buffer.from(header);
  
  if (jobsSecret) {
    const expected = Buffer.from(`Bearer ${jobsSecret}`);
    if (expected.length === received.length && timingSafeEqual(expected, received)) {
      return true;
    }
  }
  
  if (cronSecret) {
    const expected = Buffer.from(`Bearer ${cronSecret}`);
    if (expected.length === received.length && timingSafeEqual(expected, received)) {
      return true;
    }
  }
  
  return false;
}

async function runJobs() {
  try {
    const result = await runOpsJobs();
    return NextResponse.json(result);
  } catch (error) {
    console.error("[ops/jobs]", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Failed to process ops jobs" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return runJobs();
}

export async function POST(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return runJobs();
}
