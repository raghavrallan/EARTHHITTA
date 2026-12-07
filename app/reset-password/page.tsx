import { Suspense } from "react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { ResetForm } from "@/components/auth/forms";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <StoreFrame>
        <AuthPanel eyebrow="Account" title="Choose a new password" lede="Use at least 8 characters.">
          <ResetForm />
        </AuthPanel>
      </StoreFrame>
    </Suspense>
  );
}
