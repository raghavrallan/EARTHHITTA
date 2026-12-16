"use client";

import { useEffect } from "react";
import { clearJournalDraft, clearProductDraft } from "@/app/admin/actions";
import { JOURNAL_DRAFT_STORAGE, PRODUCT_DRAFT_STORAGE } from "@/lib/desk-helpers";

/** Clears the matching desk draft cookie (and sessionStorage) after the page has applied it once. */
export function ClearDeskDraft({ kind }: { kind: "product" | "journal" }) {
  useEffect(() => {
    try {
      sessionStorage.removeItem(kind === "product" ? PRODUCT_DRAFT_STORAGE : JOURNAL_DRAFT_STORAGE);
    } catch {
      /* ignore */
    }
    if (kind === "product") {
      void clearProductDraft();
      return;
    }
    void clearJournalDraft();
  }, [kind]);

  return null;
}
