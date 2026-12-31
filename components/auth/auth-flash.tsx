"use client";

import { Toast } from "@/components/ui/toast";

export type AuthFlashKind = "registered" | "link-error";

const copy: Record<
  AuthFlashKind,
  { tone: "ok" | "error"; title: string; body: string }
> = {
  registered: {
    tone: "ok",
    title: "Check your inbox",
    body: "We sent a confirmation link to your email. Confirm it, then sign in.",
  },
  "link-error": {
    tone: "error",
    title: "That link is no longer valid",
    body: "Request a new confirmation or reset link, or sign in if your account is already confirmed.",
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
