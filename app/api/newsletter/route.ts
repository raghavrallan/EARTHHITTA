import { NextResponse } from "next/server";
import { newsletterResult } from "@/lib/errors";
import { emailSchema } from "@/lib/validation";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = emailSchema.safeParse(
    body && typeof body === "object" && "email" in body ? body.email : null,
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase.from("newsletter_subscribers").insert({ email: parsed.data });
  const outcome = newsletterResult(error?.code);
  if (outcome === "already") {
    return NextResponse.json({ created: false });
  }
  if (outcome === "failed") {
    return NextResponse.json({ error: "The harvest list could not be saved." }, { status: 500 });
  }
  return NextResponse.json({ created: true });
}
