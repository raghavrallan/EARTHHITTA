import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { ResetForm } from "@/components/auth/forms";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { Notice } from "@/components/ui/forms";
import { createClient } from "@/lib/supabase/server";
import { privatePageMetadata } from "@/lib/seo";

export const metadata: Metadata = privatePageMetadata({
  path: "/reset-password",
  title: "Choose a new password — EARTHHITTA",
});

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <ResetPassword />
    </Suspense>
  );
}

async function ResetPassword() {
  // Session-only check. Never read email (or tokens) from the URL/query.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <StoreFrame>
      <AuthPanel
        eyebrow="Account"
        title="Choose a new password"
        lede={user ? "Use at least 8 characters." : "That reset link has expired or is invalid."}
      >
        {user ? (
          <ResetForm />
        ) : (
          <>
            <Notice tone="error">
              Request a new reset link, then open it from your email. We never use an email from the
              address bar.
            </Notice>
            <Link
              href="/forgot-password"
              className="font-body text-body text-primary underline-offset-4 hover:underline"
            >
              Send a new link
            </Link>
            <Link href="/login" className="font-body text-body text-primary underline-offset-4 hover:underline">
              Back to sign in
            </Link>
          </>
        )}
      </AuthPanel>
    </StoreFrame>
  );
}
