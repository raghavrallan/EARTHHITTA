"use client";

import { useActionState } from "react";
import { submitReview } from "@/app/checkout/actions";
import { Field, Notice, fieldClass, primaryButton } from "@/components/ui/forms";
import type { SubscribeState } from "@/lib/types";

const idle: SubscribeState = { status: "idle", message: "" };

export function ReviewForm({ productId }: { productId: string }) {
  const [state, action, pending] = useActionState(submitReview, idle);

  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <input type="hidden" name="productId" value={productId} />
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Rating
        <select name="rating" defaultValue="5" className={fieldClass}>
          <option value="5">5</option>
          <option value="4">4</option>
          <option value="3">3</option>
          <option value="2">2</option>
          <option value="1">1</option>
        </select>
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        Review
        <textarea name="body" required minLength={20} rows={4} className={fieldClass} />
      </label>
      <Field label="Place, if you want it shown" name="location" required={false} />
      {state.message ? <Notice tone={state.status === "success" ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={primaryButton} disabled={pending}>
        {pending ? "Saving" : "Publish review"}
      </button>
    </form>
  );
}
