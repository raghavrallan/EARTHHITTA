"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Toast } from "@/components/ui/toast";

export type AuthFlashKind = "registered" | "link-error" | "reset" | "denied";

const copy: Record<
  AuthFlashKind,
  { tone: "ok" | "error"; title: string; body: ReactNode }
> = {
  registered: {
    tone: "ok",
    title: "Check your inbox",
    body: (
      <>
        We sent a confirmation link to your email. Confirm it, then sign in. If no
        email arrives in a few minutes, you may already have an account — try signing
        in or{" "}
        <Link href="/forgot-password" className="text-primary underline-offset-4 hover:underline">
          reset your password
        </Link>
        .
      </>
    ),
  },
  "link-error": {
    tone: "error",
    title: "That link is no longer valid",
    body: "Request a new confirmation or reset link, or sign in if your account is already confirmed.",
  },
  reset: {
    tone: "ok",
    title: "Password updated",
    body: "Your password was changed. Sign in with your new password.",
  },
  denied: {
    tone: "error",
    title: "That sign-in was cancelled",
    body: "Access was denied or cancelled. Try again, or request a new confirmation or reset link.",
  },
};

export function AuthFlash({ kind }: { kind: AuthFlashKind }) {
  const flash = copy[kind];
  return (
    <Toast tone={flash.tone} title={flash.title}>
      {flash.body}
    </Toast>
  );
}
