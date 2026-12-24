"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { withQuery } from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import {
  customerNoteAddSchema,
  customerNoteDeleteSchema,
  mapCustomerNotesError,
  parseCustomerUuid,
} from "@/lib/customer-notes";
import { firstZodMessage } from "@/lib/desk-helpers";
import { createClient } from "@/lib/supabase/server";

function notice(customerId: string | null, message: string): never {
  if (!customerId) {
    redirect(withQuery("/admin/customers", { notice: message }));
  }
  redirect(withQuery(`/admin/customers/${customerId}`, { notice: message }));
}

/**
 * Append an admin-only internal note for a customer.
 * Cookie-session client enforces is_admin() RLS — never service-role.
 */
export async function addCustomerNote(formData: FormData): Promise<void> {
  const admin = await requireAdmin();

  const rawCustomerId = String(formData.get("customerId") ?? "");
  const customerId = parseCustomerUuid(rawCustomerId);

  const parsed = customerNoteAddSchema.safeParse({
    customerId: formData.get("customerId"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    notice(customerId, firstZodMessage(parsed.error, "Enter a valid note."));
  }

  const supabase = await createClient();
  const { error } = await supabase.from("customer_notes").insert({
    customer_id: parsed.data.customerId,
    author_id: admin.id,
    body: parsed.data.body,
  });

  if (error) {
    console.error(error);
    notice(parsed.data.customerId, mapCustomerNotesError(error));
  }

  revalidatePath(`/admin/customers/${parsed.data.customerId}`);
  revalidatePath("/admin/customers");
  notice(parsed.data.customerId, "Note added.");
}

/**
 * Delete an admin-only internal note for a customer.
 * Cookie-session client enforces is_admin() RLS — never service-role.
 */
export async function deleteCustomerNote(formData: FormData): Promise<void> {
  await requireAdmin();

  const rawCustomerId = String(formData.get("customerId") ?? "");
  const customerId = parseCustomerUuid(rawCustomerId);

  const parsed = customerNoteDeleteSchema.safeParse({
    customerId: formData.get("customerId"),
    noteId: formData.get("noteId"),
  });

  if (!parsed.success) {
    notice(customerId, firstZodMessage(parsed.error, "Choose a note to remove."));
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("customer_notes")
    .delete()
    .eq("id", parsed.data.noteId)
    .eq("customer_id", parsed.data.customerId);

  if (error) {
    console.error(error);
    notice(parsed.data.customerId, mapCustomerNotesError(error));
  }

  revalidatePath(`/admin/customers/${parsed.data.customerId}`);
  revalidatePath("/admin/customers");
  notice(parsed.data.customerId, "Note removed.");
}
