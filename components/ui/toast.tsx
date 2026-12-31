"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export type ToastTone = "ok" | "error";

const AUTO_DISMISS_MS = 7000;

export function Toast({
  tone = "ok",
  title,
  children,
  durationMs = AUTO_DISMISS_MS,
  onDismiss,
}: {
  tone?: ToastTone;
  title: string;
  children: ReactNode;
  durationMs?: number;
  onDismiss?: () => void;
}) {
  const [open, setOpen] = useState(true);
  const remainingRef = useRef(durationMs);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pausedRef = useRef(false);
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  function clearTimer() {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function dismiss() {
    clearTimer();
    setOpen(false);
    onDismissRef.current?.();
  }

  function startTimer() {
    clearTimer();
    if (pausedRef.current || remainingRef.current <= 0) {
      return;
    }
    startedAtRef.current = Date.now();
    timerRef.current = setTimeout(() => {
      dismiss();
    }, remainingRef.current);
  }

  function pauseTimer() {
    if (pausedRef.current) {
      return;
    }
    pausedRef.current = true;
    if (startedAtRef.current !== null) {
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
      startedAtRef.current = null;
    }
    clearTimer();
  }

  function resumeTimer() {
    if (!pausedRef.current) {
      return;
    }
    pausedRef.current = false;
    startTimer();
  }

  useEffect(() => {
    remainingRef.current = durationMs;
    pausedRef.current = false;
    startTimer();
    return () => {
      clearTimer();
    };
    // Auto-dismiss timer is intentionally started once per mount / duration change.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- startTimer closes over refs
  }, [durationMs]);

  if (!open) {
    return null;
  }

  const isError = tone === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      aria-atomic="true"
      className="pointer-events-auto fixed inset-x-0 top-4 z-[60] flex justify-center px-4 sm:inset-x-auto sm:right-4 sm:left-auto sm:justify-end sm:px-0"
      onMouseEnter={pauseTimer}
      onMouseLeave={resumeTimer}
      onFocusCapture={pauseTimer}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          resumeTimer();
        }
      }}
    >
      <div
        className={[
          "earthhitta-toast w-full max-w-sm border bg-[#fffdf8] px-4 py-3 shadow-[0_8px_24px_rgba(30,52,35,0.12)]",
          isError ? "border-tertiary/40" : "border-[#e6ddd0]",
        ].join(" ")}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-[Georgia,Times_New_Roman,serif] text-title text-[#1e3423]">{title}</p>
            <div className="mt-1 font-body text-body text-on-surface-variant">{children}</div>
          </div>
          <button
            type="button"
            className="shrink-0 rounded-[0.125rem] px-2 py-1 font-body text-label-sm uppercase tracking-wider text-[#1e3423] hover:bg-surface-low"
            aria-label="Dismiss notification"
            onClick={dismiss}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
