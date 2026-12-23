import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { LoginForm } from "@/components/auth/forms";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { getProfile } from "@/lib/auth";
import { safeNext } from "@/lib/navigation";
import { privatePageMetadata } from "@/lib/seo";

export const metadata: Metadata = privatePageMetadata({ path: "/login", title: "Sign in — EARTHHITTA" });

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}

async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const params = await searchParams;
  const nextPath = safeNext(params.next);
  const profile = await getProfile();
  if (profile) {
    redirect(nextPath);
  }

  return (
    <StoreFrame>
      <AuthPanel eyebrow="Account" title="Sign in" lede="Your bag and orders stay with this account.">
        {params.error === "link" ? (
          <p className="font-body text-body text-tertiary">That link has expired. Request a new one.</p>
        ) : null}
        <LoginForm nextPath={nextPath} />
      </AuthPanel>
    </StoreFrame>
  );
}
