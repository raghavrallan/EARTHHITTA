import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { RegisterForm } from "@/components/auth/forms";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { getProfile } from "@/lib/auth";
import { safeNext } from "@/lib/navigation";
import { privatePageMetadata } from "@/lib/seo";

export const metadata: Metadata = privatePageMetadata({
  path: "/register",
  title: "Create account — EARTHHITTA",
});

export default function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Register searchParams={searchParams} />
    </Suspense>
  );
}

async function Register({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const params = await searchParams;
  const nextPath = safeNext(params.next);
  if (await getProfile()) {
    redirect(nextPath);
  }

  return (
    <StoreFrame>
      <AuthPanel eyebrow="Account" title="Create an account" lede="The shop opens a bag for you when the account is created.">
        <RegisterForm nextPath={nextPath} />
      </AuthPanel>
    </StoreFrame>
  );
}
