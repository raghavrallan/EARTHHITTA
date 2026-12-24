import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { InquiryForm } from "@/components/storefront/inquiry-form";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { publicPageMetadata } from "@/lib/seo";

export const metadata: Metadata = publicPageMetadata({
  path: "/contact",
  title: "Contact — EARTHHITTA",
  description: "Write to the Earthhitta apothecary with a formulation question or order note.",
});

export default function ContactPage() {
  return (
    <Suspense fallback={<RouteLoading label="Contact" />}>
      <StoreFrame>
        <AuthPanel
          wide
          eyebrow="Apothecary"
          title="Write to us"
          lede="Share a formulation question, an order note, or a quiet ritual inquiry. We read every message and reply by email."
        >
          <InquiryForm />
        </AuthPanel>
      </StoreFrame>
    </Suspense>
  );
}
