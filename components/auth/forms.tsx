"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import Link from "next/link";
import {
  requestPasswordReset,
  signIn,
  signUp,
  updatePassword,
} from "@/app/auth/actions";
import { Field, Notice, fieldClass, primaryButton } from "@/components/ui/forms";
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
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}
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
  const emailId = useId();
  const statusId = useId();
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.status === "error" && state.message) {
      emailRef.current?.focus();
    }
  }, [state.status, state.message]);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary" htmlFor={emailId}>
        Email
        <input
          ref={emailRef}
          id={emailId}
          className={fieldClass}
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-invalid={state.status === "error" ? true : undefined}
          aria-describedby={state.message ? statusId : undefined}
        />
      </label>
      {state.message ? (
        <Notice id={statusId} tone={state.status === "success" ? "ok" : "error"}>
          {state.message}
        </Notice>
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
  const passwordId = useId();
  const confirmId = useId();
  const statusId = useId();
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.status !== "error" || !state.message) {
      return;
    }
    if (state.field === "confirmPassword") {
      confirmRef.current?.focus();
      return;
    }
    passwordRef.current?.focus();
  }, [state.status, state.message, state.field]);

  const hasError = state.status === "error" && Boolean(state.message);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary" htmlFor={passwordId}>
        New password
        <input
          ref={passwordRef}
          id={passwordId}
          className={fieldClass}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          aria-invalid={hasError ? true : undefined}
          aria-describedby={hasError ? statusId : undefined}
        />
      </label>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary" htmlFor={confirmId}>
        Confirm new password
        <input
          ref={confirmRef}
          id={confirmId}
          className={fieldClass}
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          aria-invalid={hasError ? true : undefined}
          aria-describedby={hasError ? statusId : undefined}
        />
      </label>
      {hasError ? (
        <Notice id={statusId} tone="error">
          {state.message}
        </Notice>
      ) : null}
      <button className={`${primaryButton} w-full`} disabled={pending}>
        {pending ? "Saving" : "Save password"}
      </button>
      <Link href="/login" className="font-body text-body text-primary underline-offset-4 hover:underline">
        Back to sign in
      </Link>
    </form>
  );
}
