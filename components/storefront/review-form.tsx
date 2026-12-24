"use client";

import { useActionState, useId } from "react";
import { submitReview } from "@/app/checkout/actions";
import { Field, Notice, fieldClass, primaryButton } from "@/components/ui/forms";
import type { SubscribeState } from "@/lib/types";

const idle: SubscribeState = { status: "idle", message: "" };

export function ReviewForm({ productId }: { productId: string }) {
  const [state, action, pending] = useActionState(submitReview, idle);
  const ratingId = useId();
  const bodyId = useId();
  const statusId = useId();

  return (
    <form action={action} className="grid gap-4 rounded-xl bg-surface p-6 shadow-sm md:grid-cols-2">
      <input type="hidden" name="productId" value={productId} />
      <label
        htmlFor={ratingId}
        className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary"
      >
        Rating
        <select id={ratingId} name="rating" defaultValue="5" className={fieldClass}>
          <option value="5">5</option>
          <option value="4">4</option>
          <option value="3">3</option>
          <option value="2">2</option>
          <option value="1">1</option>
        </select>
      </label>
      <Field label="Place, if you want it shown" name="location" required={false} />
      <label
        htmlFor={bodyId}
        className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary md:col-span-2"
      >
        Review
        <textarea
          id={bodyId}
          name="body"
          required
          minLength={20}
          rows={4}
          className={fieldClass}
          aria-invalid={state.status === "error" ? true : undefined}
          aria-describedby={state.message ? statusId : undefined}
        />
      </label>
      {state.message ? (
        <div id={statusId} className="md:col-span-2">
          <Notice tone={state.status === "success" ? "ok" : "error"}>{state.message}</Notice>
        </div>
      ) : null}
      <p className="font-body text-label-sm text-on-surface-variant md:col-span-2">
        Only a paid, non-cancelled order for this formulation can publish a review.
      </p>
      <button className={`${primaryButton} md:col-span-2 md:justify-self-start`} disabled={pending}>
        {pending ? "Saving" : "Publish review"}
      </button>
    </form>
  );
}
