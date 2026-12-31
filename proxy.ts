import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { adminPath, requiresSession, roleMayEnterDesk } from "@/lib/navigation";
import { sanitizeNextPath } from "@/lib/security-headers";

function isRouterPrefetch(request: NextRequest): boolean {
  return (
    request.headers.get("Next-Router-Prefetch") === "1" ||
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("Purpose") === "prefetch" ||
    request.headers.get("purpose") === "prefetch"
  );
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // Skip session work for RSC/router prefetch on public paths. Protected prefixes
  // and /auth/callback still run so redirects and cookie refresh stay correct.
  // Never forward auth/user id via request headers — that is spoofable.
  if (isRouterPrefetch(request) && !requiresSession(path) && !adminPath(path) && path !== "/auth/callback") {
    return NextResponse.next({ request });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    console.error("Supabase public configuration missing for proxy (URL or anon/publishable key).");
    return new NextResponse("Internal Server Error", { status: 500 });
  }

  let supabaseResponse = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  // Keep getUser() (not getClaims): hosted project has no asymmetric JWT signing
  // keys, so getClaims would fall back to a network call anyway.
  // Never forward auth/user id via request headers — that is spoofable.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && requiresSession(path)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    // Pathname is already relative; still run through the allow-list so a
    // crafted path cannot become an open redirect via ?next=.
    redirectUrl.searchParams.set("next", sanitizeNextPath(path, "/account"));
    return NextResponse.redirect(redirectUrl);
  }

  if (user && adminPath(path)) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (!roleMayEnterDesk(profile?.role)) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/account";
      redirectUrl.search = "";
      return NextResponse.redirect(redirectUrl);
    }
  }

  return supabaseResponse;
}

export const config = {
  // Skip static assets, public catalog/home API, newsletter, Razorpay webhook,
  // and ops cron routes (those use their own secrets). Keep /api/cart so the
  // session cookie can refresh. Guards on /admin, /account, /checkout, /cart
  // and /auth/callback still run.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/home(?:/|$)|api/newsletter(?:/|$)|api/razorpay(?:/|$)|api/ops(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
