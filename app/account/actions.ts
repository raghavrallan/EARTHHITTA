"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { changePasswordSchema } from "@/lib/validation";

export async function updateName(formData: FormData): Promise<void> {
  const profile = await requireProfile("/account");
  const parsed = z.string().trim().min(2).max(80).safeParse(formData.get("fullName"));
  if (!parsed.success) {
    redirect("/account/profile?notice=Enter+your+name.");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data })
    .eq("id", profile.id);
  if (error) {
    redirect("/account/profile?notice=The+name+could+not+be+saved.");
  }
  redirect("/account/profile?notice=Name+saved.");
}

export async function changePassword(formData: FormData): Promise<void> {
  const profile = await requireProfile("/account/profile");
  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Check the password.";
    redirect(`/account/profile?notice=${encodeURIComponent(message)}`);
  }

  const supabase = await createClient();
  const { error: currentError } = await supabase.auth.signInWithPassword({
    email: profile.email,
    password: parsed.data.currentPassword,
  });
  if (currentError) {
    redirect("/account/profile?notice=The+current+password+is+wrong.");
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    redirect("/account/profile?notice=The+password+could+not+be+changed.");
  }

  await supabase.auth.signOut({ scope: "others" });
  redirect("/account/profile?notice=Password+changed.+Other+sessions+were+signed+out.");
}
