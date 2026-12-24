"use client";

import { quietButton } from "@/components/ui/forms";

export function PrintPackSlipButton() {
  return (
    <button type="button" className={`${quietButton} print:hidden`} onClick={() => window.print()}>
      Print pack slip
    </button>
  );
}
