"use client";

import { useActionState, useId } from "react";
import { submitInquiryAction } from "@/app/contact/actions";
import { Field, Notice, fieldClass, primaryButton } from "@/components/ui/forms";
import type { SubscribeState } from "@/lib/types";

const initialState: SubscribeState = { status: "idle", message: "" };

export function InquiryForm() {
  const [state, action, pending] = useActionState(submitInquiryAction, initialState);
  const messageId = useId();
  const statusId = useId();

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Name" name="name" autoComplete="name" />
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field
        label="Order reference (optional)"
        name="orderNumber"
        autoComplete="off"
        required={false}
      />
      <label
        htmlFor={messageId}
        className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary"
      >
        Message
        <textarea
          id={messageId}
          name="message"
          required
          rows={6}
          minLength={10}
          maxLength={2000}
          className={fieldClass}
          placeholder="How can the apothecary help?"
          aria-invalid={state.status === "error" ? true : undefined}
          aria-describedby={state.message ? statusId : undefined}
        />
      </label>
      {state.message ? (
        <div id={statusId}>
          <Notice tone={state.status === "success" ? "ok" : "error"}>{state.message}</Notice>
        </div>
      ) : null}
      <button type="submit" className={`${primaryButton} w-full sm:w-auto`} disabled={pending}>
        {pending ? "Sending" : "Send message"}
      </button>
    </form>
  );
}
