"use client";

import { useActionState } from "react";
import { subscribeToSanctuary } from "@/app/actions";
import type { SubscribeState } from "@/lib/types";

const initialState: SubscribeState = { status: "idle", message: "" };

interface NewsletterFormProps {
  variant: "banner" | "footer";
  submitLabel: string;
}

export function NewsletterForm({ variant, submitLabel }: NewsletterFormProps) {
  const [state, action, pending] = useActionState(subscribeToSanctuary, initialState);
  const banner = variant === "banner";

  return (
    <form action={action} className={banner ? "mt-2 w-full max-w-md" : "mt-1 w-full"}>
      <div className={`flex gap-2 ${banner ? "flex-col sm:flex-row" : "flex-col sm:flex-row"}`}>
        <label className="sr-only" htmlFor={banner ? "sanctuary-email" : "footer-email"}>
          Email address
        </label>
        <input
          id={banner ? "sanctuary-email" : "footer-email"}
          name="email"
          type="email"
          required
          placeholder={banner ? "Enter your email address" : "Your email address"}
          className={
            banner
              ? "flex-1 rounded-[0.125rem] bg-surface px-5 py-3 font-body text-body text-on-surface placeholder:text-outline focus:outline-none"
              : "flex-1 rounded-[0.125rem] bg-surface-container px-4 py-2 font-body text-body text-on-surface placeholder:text-outline focus:outline-none"
          }
        />
        <button
          type="submit"
          disabled={pending}
          className={
            banner
              ? "shrink-0 rounded-[0.125rem] bg-tertiary-container px-8 py-3 font-body text-label uppercase tracking-wider text-on-tertiary-container shadow-md transition-colors hover:bg-tertiary disabled:opacity-60"
              : "shrink-0 rounded-[0.125rem] bg-primary-container px-5 py-2 font-body text-label uppercase tracking-wider text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
          }
        >
          {pending ? "Joining" : submitLabel}
        </button>
      </div>
      {state.message ? (
        <p
          role="status"
          className={`mt-2 font-body text-label-sm ${
            state.status === "error"
              ? "text-tertiary"
              : banner
                ? "text-primary-fixed"
                : "text-primary"
          }`}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
