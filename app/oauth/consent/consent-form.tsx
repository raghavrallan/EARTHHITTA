"use client";

import { useActionState } from "react";
import { approveOAuthConsent, denyOAuthConsent } from "@/app/oauth/consent/actions";
import { Notice, primaryButton, quietButton } from "@/components/ui/forms";
import type { SubscribeState } from "@/lib/types";

const idle: SubscribeState = { status: "idle", message: "" };

export function OAuthConsentForm({ authorizationId }: { authorizationId: string }) {
  const [approveState, approveAction, approvePending] = useActionState(approveOAuthConsent, idle);
  const [denyState, denyAction, denyPending] = useActionState(denyOAuthConsent, idle);
  const pending = approvePending || denyPending;
  const message = approveState.message || denyState.message;

  return (
    <div className="flex flex-col gap-4">
      {message ? <Notice tone="error">{message}</Notice> : null}
      <form action={approveAction}>
        <input type="hidden" name="authorization_id" value={authorizationId} />
        <button className={`${primaryButton} w-full`} disabled={pending} type="submit">
          {approvePending ? "Approving" : "Approve"}
        </button>
      </form>
      <form action={denyAction}>
        <input type="hidden" name="authorization_id" value={authorizationId} />
        <button className={`${quietButton} w-full`} disabled={pending} type="submit">
          {denyPending ? "Denying" : "Deny"}
        </button>
      </form>
    </div>
  );
}
