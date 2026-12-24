import { NextResponse } from "next/server";
import {
  getNewsletterUnsubscribeSecret,
  verifyNewsletterUnsubscribeToken,
} from "@/lib/newsletter";
import { createServiceClient } from "@/lib/supabase/service";

const BAD_TOKEN_MESSAGE = "This unsubscribe link is invalid or has expired.";
const OK_MESSAGE = "You have been unsubscribed from the Earthhitta harvest list.";
const ERROR_MESSAGE = "We could not complete that unsubscribe request. Please try again later.";

function htmlPage(title: string, body: string, status: number): NextResponse {
  const markup = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
</head>
<body>
  <main>
    <h1>${title}</h1>
    <p>${body}</p>
  </main>
</body>
</html>`;
  return new NextResponse(markup, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function tokenFromRequest(request: Request): string | null {
  const url = new URL(request.url);
  const fromQuery = url.searchParams.get("token");
  if (fromQuery) {
    return fromQuery;
  }
  return null;
}

async function tokenFromPost(request: Request): Promise<string | null> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const form = await request.formData().catch(() => null);
    const value = form?.get("token");
    return typeof value === "string" ? value : null;
  }
  if (contentType.includes("application/json")) {
    const body: unknown = await request.json().catch(() => null);
    if (body && typeof body === "object" && "token" in body) {
      const value = (body as { token?: unknown }).token;
      return typeof value === "string" ? value : null;
    }
  }
  // List-Unsubscribe=One-Click clients often POST with an empty body and token in the query.
  return tokenFromRequest(request);
}

/**
 * Mark a subscriber unsubscribed via service role. Idempotent when already
 * unsubscribed. Unknown emails return success without leaking existence.
 */
async function applyUnsubscribe(email: string): Promise<"ok" | "error"> {
  try {
    const supabase = createServiceClient();
    const { data: existing, error: selectError } = await supabase
      .from("newsletter_subscribers")
      .select("email, unsubscribed_at")
      .eq("email", email)
      .maybeSingle();

    if (selectError) {
      console.error("[newsletter/unsubscribe] select failed");
      return "error";
    }
    if (!existing) {
      // Do not reveal whether the address was on the list.
      return "ok";
    }
    if (existing.unsubscribed_at) {
      return "ok";
    }

    const { error: updateError } = await supabase
      .from("newsletter_subscribers")
      .update({ unsubscribed_at: new Date().toISOString() })
      .eq("email", email)
      .is("unsubscribed_at", null);

    if (updateError) {
      console.error("[newsletter/unsubscribe] update failed");
      return "error";
    }
    return "ok";
  } catch {
    console.error("[newsletter/unsubscribe] unexpected failure");
    return "error";
  }
}

async function handleUnsubscribe(token: string | null): Promise<NextResponse> {
  const secret = getNewsletterUnsubscribeSecret();
  const email = verifyNewsletterUnsubscribeToken(token, secret);
  if (!email) {
    return htmlPage("Unsubscribe", BAD_TOKEN_MESSAGE, 400);
  }

  const result = await applyUnsubscribe(email);
  if (result === "error") {
    return htmlPage("Unsubscribe", ERROR_MESSAGE, 500);
  }
  return htmlPage("Unsubscribed", OK_MESSAGE, 200);
}

export async function GET(request: Request) {
  return handleUnsubscribe(tokenFromRequest(request));
}

export async function POST(request: Request) {
  const token = (await tokenFromPost(request)) ?? tokenFromRequest(request);
  return handleUnsubscribe(token);
}
