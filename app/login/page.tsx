import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthFlash, type AuthFlashKind } from "@/components/auth/auth-flash";
import { AuthPanel } from "@/components/auth/auth-panel";
import { LoginForm } from "@/components/auth/forms";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { Notice } from "@/components/ui/forms";
import { getProfile } from "@/lib/auth";
import { safeNext } from "@/lib/navigation";
import { privatePageMetadata } from "@/lib/seo";

export const metadata: Metadata = privatePageMetadata({ path: "/login", title: "Sign in — EARTHHITTA" });

type LoginSearchParams = Promise<{
  next?: string | string[];
  error?: string | string[];
  registered?: string | string[];
  reset?: string | string[];
}>;

function firstQueryValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

export default function LoginPage({ searchParams }: { searchParams: LoginSearchParams }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}

async function Login({ searchParams }: { searchParams: LoginSearchParams }) {
  const params = await searchParams;
  const nextPath = safeNext(firstQueryValue(params.next));
  const registered = firstQueryValue(params.registered) === "1";
  const resetDone = firstQueryValue(params.reset) === "1";
  const errorToken = firstQueryValue(params.error);
  const linkError = errorToken === "link";
  const denied = errorToken === "denied";
  const flashKind: AuthFlashKind | null = registered
    ? "registered"
    : resetDone
      ? "reset"
      : linkError
        ? "link-error"
        : denied
          ? "denied"
          : null;
  const profile = await getProfile();
  if (profile) {
    redirect(nextPath);
  }

  return (
    <StoreFrame>
      {flashKind ? <AuthFlash kind={flashKind} /> : null}
      <AuthPanel eyebrow="Account" title="Sign in" lede="Your bag and orders stay with this account.">
        {registered ? (
          <Notice tone="ok">
            Check your inbox. We sent a confirmation link to your email. Confirm it, then sign in. If
            no email arrives in a few minutes, you may already have an account — try signing in or{" "}
            <Link href="/forgot-password" className="text-primary underline-offset-4 hover:underline">
              reset your password
            </Link>
            .
          </Notice>
        ) : null}
        {resetDone ? (
          <Notice tone="ok">Your password was changed. Sign in with your new password.</Notice>
        ) : null}
        {linkError ? (
          <Notice tone="error">
            That confirmation or reset link has expired or is invalid. Request a new link, or sign in if your
            account is already confirmed.
          </Notice>
        ) : null}
        {denied ? (
          <Notice tone="error">
            Access was denied or cancelled. Try again, or{" "}
            <Link href="/forgot-password" className="text-primary underline-offset-4 hover:underline">
              request a new reset link
            </Link>
            .
          </Notice>
        ) : null}
        <LoginForm nextPath={nextPath} />
      </AuthPanel>
    </StoreFrame>
  );
}
