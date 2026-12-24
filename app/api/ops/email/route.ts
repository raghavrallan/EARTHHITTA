import { NextResponse } from "next/server";
import {
  EMAIL_OUTBOX_BATCH_DEFAULT,
  isEmailOutboxCronAuthorized,
  runEmailOutboxBatch,
} from "@/lib/email/outbox";

async function runOutbox() {
  try {
    const result = await runEmailOutboxBatch(EMAIL_OUTBOX_BATCH_DEFAULT);
    return NextResponse.json(result);
  } catch (error) {
    console.error("[ops/email]", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Failed to process email outbox" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  if (!isEmailOutboxCronAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return runOutbox();
}

export async function POST(request: Request) {
  if (!isEmailOutboxCronAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return runOutbox();
}
