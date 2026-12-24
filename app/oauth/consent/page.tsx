import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { OAuthConsentForm } from "@/app/oauth/consent/consent-form";
import { AuthPanel } from "@/components/auth/auth-panel";
import { RouteLoading } from "@/components/storefront/route-loading";
import { StoreFrame } from "@/components/storefront/store-frame";
import { Notice } from "@/components/ui/forms";
import {
  buildOAuthLoginRedirect,
  formatOAuthScopeLabel,
  isValidOAuthRedirectUrl,
  parseAuthorizationId,
  parseOAuthScopes,
} from "@/lib/oauth";
import { privatePageMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = privatePageMetadata({
  path: "/oauth/consent",
  title: "Authorize app — EARTHHITTA",
});

const GENERIC_REQUEST_ERROR =
  "This authorization request is missing or no longer valid. Return to the app and try again.";

export default function OAuthConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ authorization_id?: string; error?: string }>;
}) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <OAuthConsent searchParams={searchParams} />
    </Suspense>
  );
}

function ConsentShell({
  title,
  lede,
  children,
}: {
  title: string;
  lede?: string;
  children: ReactNode;
}) {
  return (
    <StoreFrame>
      <AuthPanel eyebrow="Authorization" title={title} lede={lede}>
        {children}
      </AuthPanel>
    </StoreFrame>
  );
}

async function OAuthConsent({
  searchParams,
}: {
  searchParams: Promise<{ authorization_id?: string; error?: string }>;
}) {
  const params = await searchParams;
  const authorizationId = parseAuthorizationId(params.authorization_id);

  if (!authorizationId) {
    return (
      <ConsentShell title="Authorization unavailable" lede={GENERIC_REQUEST_ERROR}>
        <Notice tone="error">{GENERIC_REQUEST_ERROR}</Notice>
      </ConsentShell>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(buildOAuthLoginRedirect(authorizationId));
  }

  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);

  if (error || !data) {
    return (
      <ConsentShell title="Authorization unavailable" lede={GENERIC_REQUEST_ERROR}>
        <Notice tone="error">{GENERIC_REQUEST_ERROR}</Notice>
      </ConsentShell>
    );
  }

  if ("redirect_url" in data && data.redirect_url) {
    if (isValidOAuthRedirectUrl(data.redirect_url)) {
      redirect(data.redirect_url);
    }
    return (
      <ConsentShell title="Authorization unavailable" lede={GENERIC_REQUEST_ERROR}>
        <Notice tone="error">{GENERIC_REQUEST_ERROR}</Notice>
      </ConsentShell>
    );
  }

  if (!("authorization_id" in data) || !("client" in data)) {
    return (
      <ConsentShell title="Authorization unavailable" lede={GENERIC_REQUEST_ERROR}>
        <Notice tone="error">{GENERIC_REQUEST_ERROR}</Notice>
      </ConsentShell>
    );
  }

  const clientName = data.client.name?.trim() || "An application";
  const clientUri =
    data.client.uri && isValidOAuthRedirectUrl(data.client.uri) ? data.client.uri : null;
  const scopes = parseOAuthScopes(data.scope);
  const signedInAs = data.user?.email?.trim() || user.email || "your account";
  const showActionError = params.error === "consent";

  return (
    <ConsentShell
      title={`${clientName} wants access`}
      lede="Review what this app is asking for, then approve or deny."
    >
      <dl className="flex flex-col gap-4 font-body text-body text-on-surface">
        <div>
          <dt className="text-label-sm uppercase tracking-wider text-secondary">App</dt>
          <dd className="mt-1 text-primary">{clientName}</dd>
          {clientUri ? (
            <dd className="mt-1 break-all text-on-surface-variant">
              <a
                href={clientUri}
                className="underline-offset-4 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                {clientUri}
              </a>
            </dd>
          ) : null}
        </div>
        <div>
          <dt className="text-label-sm uppercase tracking-wider text-secondary">Signed in as</dt>
          <dd className="mt-1 text-primary">{signedInAs}</dd>
        </div>
        <div>
          <dt className="text-label-sm uppercase tracking-wider text-secondary">This app can</dt>
          <dd className="mt-2">
            {scopes.length > 0 ? (
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-on-surface-variant">
                {scopes.map((scope) => (
                  <li key={scope}>{formatOAuthScopeLabel(scope)}</li>
                ))}
              </ul>
            ) : (
              <p className="text-on-surface-variant">Request basic account access.</p>
            )}
          </dd>
        </div>
      </dl>
      {showActionError ? <Notice tone="error">{GENERIC_REQUEST_ERROR}</Notice> : null}
      <OAuthConsentForm authorizationId={authorizationId} />
    </ConsentShell>
  );
}
