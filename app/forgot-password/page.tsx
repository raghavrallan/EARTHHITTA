import { Suspense } from "react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { ForgotForm } from "@/components/auth/forms";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <StoreFrame>
        <AuthPanel
          eyebrow="Account"
          title="Reset a password"
          lede="Enter the email on the account. Supabase sends a link to choose a new password."
        >
          <ForgotForm />
        </AuthPanel>
      </StoreFrame>
    </Suspense>
  );
}
