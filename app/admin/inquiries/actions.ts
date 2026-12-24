"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { firstZodMessage } from "@/lib/desk-helpers";
import {
  parseInquiryStatusFilter,
  type InquiryStatusFilter,
} from "@/lib/inquiries";
import { createClient } from "@/lib/supabase/server";

const inquiryIdSchema = z.object({
  inquiryId: z.uuid("Choose an inquiry."),
});

function back(message: string, status?: string, q?: string): never {
  const filter = parseInquiryStatusFilter(status);
  const params = new URLSearchParams({ notice: message });
  if (filter !== "all") {
    params.set("status", filter);
  }
  const query = typeof q === "string" ? q.trim() : "";
  if (query) {
    params.set("q", query);
  }
  redirect(`/admin/inquiries?${params.toString()}`);
}

async function parseInquiryAction(formData: FormData): Promise<{
  inquiryId: string;
  statusFilter: InquiryStatusFilter;
  query: string;
}> {
  const statusRaw = String(formData.get("status") ?? "");
  const query = String(formData.get("q") ?? "");
  const parsed = inquiryIdSchema.safeParse({
    inquiryId: formData.get("inquiryId"),
  });
  if (!parsed.success) {
    back(firstZodMessage(parsed.error, "Choose an inquiry."), statusRaw, query);
  }
  return {
    inquiryId: parsed.data.inquiryId,
    statusFilter: parseInquiryStatusFilter(statusRaw),
    query,
  };
}

/** Admin: mark an open inquiry resolved. */
export async function resolveInquiryAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const { inquiryId, statusFilter, query } = await parseInquiryAction(formData);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inquiries")
    .update({ status: "resolved", resolved_at: new Date().toISOString() })
    .eq("id", inquiryId)
    .eq("status", "open")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[admin/inquiries] resolve failed");
    back("That inquiry could not be marked resolved.", statusFilter, query);
  }
  if (!data) {
    back("That inquiry was not found or already updated.", statusFilter, query);
  }

  revalidatePath("/admin/inquiries");
  back("Inquiry marked resolved.", statusFilter, query);
}

/** Admin: reopen a resolved inquiry. */
export async function reopenInquiryAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const { inquiryId, statusFilter, query } = await parseInquiryAction(formData);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inquiries")
    .update({ status: "open", resolved_at: null })
    .eq("id", inquiryId)
    .eq("status", "resolved")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[admin/inquiries] reopen failed");
    back("That inquiry could not be reopened.", statusFilter, query);
  }
  if (!data) {
    back("That inquiry was not found or already updated.", statusFilter, query);
  }

  revalidatePath("/admin/inquiries");
  back("Inquiry reopened.", statusFilter, query);
}
