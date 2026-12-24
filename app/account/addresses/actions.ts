"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { dbMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import {
  customerAddressDeleteSchema,
  customerAddressSetDefaultSchema,
  parseCustomerAddressCreateInput,
  parseCustomerAddressUpdateInput,
} from "@/lib/validation";

function addressesNotice(message: string): never {
  redirect(`/account/addresses?notice=${encodeURIComponent(message)}`);
}

function revalidateAddresses() {
  revalidatePath("/account/addresses");
  revalidatePath("/account/profile");
  revalidatePath("/account");
}

export async function createCustomerAddress(formData: FormData): Promise<void> {
  const profile = await requireProfile("/account/addresses");
  const parsed = parseCustomerAddressCreateInput({
    label: formData.get("label"),
    fullName: formData.get("fullName"),
    line1: formData.get("line1"),
    city: formData.get("city"),
    region: formData.get("region"),
    postalCode: formData.get("postalCode"),
    country: formData.get("country"),
    phone: formData.get("phone"),
    isDefault: formData.get("isDefault"),
  });
  if (!parsed.success) {
    addressesNotice(parsed.error.issues[0]?.message ?? "Check the address.");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("customer_addresses").insert({
    user_id: profile.id,
    label: parsed.data.label,
    full_name: parsed.data.fullName,
    line1: parsed.data.line1,
    city: parsed.data.city,
    region: parsed.data.region,
    postal_code: parsed.data.postalCode,
    country: parsed.data.country,
    phone: parsed.data.phone,
    is_default: parsed.data.isDefault,
  });
  if (error) {
    addressesNotice(dbMessage(error));
  }

  revalidateAddresses();
  addressesNotice("Address saved.");
}

export async function updateCustomerAddress(formData: FormData): Promise<void> {
  const profile = await requireProfile("/account/addresses");
  const parsed = parseCustomerAddressUpdateInput({
    addressId: formData.get("addressId"),
    label: formData.get("label"),
    fullName: formData.get("fullName"),
    line1: formData.get("line1"),
    city: formData.get("city"),
    region: formData.get("region"),
    postalCode: formData.get("postalCode"),
    country: formData.get("country"),
    phone: formData.get("phone"),
    isDefault: formData.get("isDefault"),
  });
  if (!parsed.success) {
    addressesNotice(parsed.error.issues[0]?.message ?? "Check the address.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_addresses")
    .update({
      label: parsed.data.label,
      full_name: parsed.data.fullName,
      line1: parsed.data.line1,
      city: parsed.data.city,
      region: parsed.data.region,
      postal_code: parsed.data.postalCode,
      country: parsed.data.country,
      phone: parsed.data.phone,
      is_default: parsed.data.isDefault,
    })
    .eq("id", parsed.data.addressId)
    .eq("user_id", profile.id)
    .select("id")
    .maybeSingle();
  if (error) {
    addressesNotice(dbMessage(error));
  }
  if (!data) {
    addressesNotice("That address could not be found.");
  }

  revalidateAddresses();
  addressesNotice("Address updated.");
}

export async function deleteCustomerAddress(formData: FormData): Promise<void> {
  const profile = await requireProfile("/account/addresses");
  const parsed = customerAddressDeleteSchema.safeParse({
    addressId: formData.get("addressId"),
  });
  if (!parsed.success) {
    addressesNotice(parsed.error.issues[0]?.message ?? "Choose an address to remove.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_addresses")
    .delete()
    .eq("id", parsed.data.addressId)
    .eq("user_id", profile.id)
    .select("id")
    .maybeSingle();
  if (error) {
    addressesNotice(dbMessage(error));
  }
  if (!data) {
    addressesNotice("That address could not be found.");
  }

  revalidateAddresses();
  addressesNotice("Address removed.");
}

export async function setDefaultCustomerAddress(formData: FormData): Promise<void> {
  await requireProfile("/account/addresses");
  const parsed = customerAddressSetDefaultSchema.safeParse({
    addressId: formData.get("addressId"),
  });
  if (!parsed.success) {
    addressesNotice(parsed.error.issues[0]?.message ?? "Choose an address to make default.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_default_customer_address", {
    p_address_id: parsed.data.addressId,
  });
  if (error) {
    addressesNotice(dbMessage(error));
  }

  revalidateAddresses();
  addressesNotice("Default address updated.");
}
