"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  requestPasswordReset,
  signIn,
  signUp,
  updatePassword,
} from "@/app/auth/actions";
import { Field, Notice, primaryButton } from "@/components/ui/forms";
import type { SubscribeState } from "@/lib/types";

const idle: SubscribeState = { status: "idle", message: "" };

export function LoginForm({ nextPath }: { nextPath: string }) {
  const [state, action, pending] = useActionState(signIn, idle);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={nextPath} />
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      {state.message ? <Notice tone="error">{state.message}</Notice> : null}
      <button className={`${primaryButton} w-full`} disabled={pending}>
        {pending ? "Signing in" : "Sign in"}
      </button>
      <div className="flex flex-wrap gap-x-5 gap-y-2 font-body text-body">
        <Link href="/forgot-password" className="text-primary underline-offset-4 hover:underline">
          Forgot password
        </Link>
        <Link href={`/register?next=${encodeURIComponent(nextPath)}`} className="text-primary underline-offset-4 hover:underline">
          Create an account
        </Link>
      </div>
    </form>
  );
}

export function RegisterForm({ nextPath }: { nextPath: string }) {
  const [state, action, pending] = useActionState(signUp, idle);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={nextPath} />
      <Field label="Name" name="fullName" autoComplete="name" />
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field label="Password" name="password" type="password" autoComplete="new-password" />
      {state.message ? (
        <Notice tone={state.status === "success" ? "ok" : "error"}>{state.message}</Notice>
      ) : null}
      <button className={`${primaryButton} w-full`} disabled={pending}>
        {pending ? "Creating" : "Create account"}
      </button>
      <Link href={`/login?next=${encodeURIComponent(nextPath)}`} className="font-body text-body text-primary underline-offset-4 hover:underline">
        Already have an account
      </Link>
    </form>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, idle);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Email" name="email" type="email" autoComplete="email" />
      {state.message ? (
        <Notice tone={state.status === "success" ? "ok" : "error"}>{state.message}</Notice>
      ) : null}
      <button className={`${primaryButton} w-full`} disabled={pending}>
        {pending ? "Sending" : "Send reset link"}
      </button>
      <Link href="/login" className="font-body text-body text-primary underline-offset-4 hover:underline">
        Back to sign in
      </Link>
    </form>
  );
}

export function ResetForm() {
  const [state, action, pending] = useActionState(updatePassword, idle);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="New password" name="password" type="password" autoComplete="new-password" />
      {state.message ? <Notice tone="error">{state.message}</Notice> : null}
      <button className={`${primaryButton} w-full`} disabled={pending}>
        {pending ? "Saving" : "Save password"}
      </button>
    </form>
  );
}
