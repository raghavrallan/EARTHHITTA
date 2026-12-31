"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { withQuery } from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import { CACHE_TAG_HOME, updatePublicCatalogTags } from "@/lib/cache/public-catalog";
import {
  botanicalWritePayload,
  craftStepWritePayload,
  editorialStorefrontPaths,
  editorialWritePayload,
  mapContentCmsError,
  optionalFormValue,
  parseContentSlug,
  parseContentUuid,
  validateBotanicalInput,
  validateCraftStepInput,
  validateEditorialInput,
  type ContentTab,
} from "@/lib/content-cms";
import { createClient } from "@/lib/supabase/server";

function notice(
  message: string,
  query: { tab?: ContentTab; edit?: string } = {},
): never {
  redirect(
    withQuery("/admin/content", {
      tab: query.tab,
      edit: query.edit,
      notice: message,
    }),
  );
}

function revalidateHomeContent(): void {
  revalidatePath("/");
  revalidatePath("/ingredients");
  revalidatePath("/story");
  revalidatePath("/pages/shipping");
  revalidatePath("/pages/faq");
  revalidatePath("/pages/privacy");
  revalidatePath("/pages/terms");
  revalidatePath("/admin/content");
  updatePublicCatalogTags(CACHE_TAG_HOME);
}

function revalidateEditorialSlug(slug: string, previousSlug?: string): void {
  revalidateHomeContent();
  for (const path of editorialStorefrontPaths(slug)) {
    revalidatePath(path);
  }
  if (previousSlug && previousSlug !== slug) {
    for (const path of editorialStorefrontPaths(previousSlug)) {
      revalidatePath(path);
    }
  }
}

function readBotanicalForm(formData: FormData) {
  return validateBotanicalInput({
    origin: optionalFormValue(formData.get("origin")),
    name: optionalFormValue(formData.get("name")),
    latin: optionalFormValue(formData.get("latin")),
    body: optionalFormValue(formData.get("body")),
    icon: optionalFormValue(formData.get("icon")),
    sort_order: optionalFormValue(formData.get("sortOrder")),
  });
}

function readCraftForm(formData: FormData) {
  return validateCraftStepInput({
    step_number: optionalFormValue(formData.get("stepNumber")),
    title: optionalFormValue(formData.get("title")),
    body: optionalFormValue(formData.get("body")),
    icon: optionalFormValue(formData.get("icon")),
    label: optionalFormValue(formData.get("label")),
    sort_order: optionalFormValue(formData.get("sortOrder")),
  });
}

function readEditorialForm(formData: FormData) {
  return validateEditorialInput({
    slug: optionalFormValue(formData.get("slug")),
    kicker: optionalFormValue(formData.get("kicker")) ?? "",
    title: optionalFormValue(formData.get("title")),
    subtitle: optionalFormValue(formData.get("subtitle")) ?? "",
    body: optionalFormValue(formData.get("body")),
    image_url: optionalFormValue(formData.get("imageUrl")) ?? "",
    image_alt: optionalFormValue(formData.get("imageAlt")) ?? "",
    extra: optionalFormValue(formData.get("extra")) ?? "",
  });
}

/** Admin: insert a botanical row. */
export async function createBotanical(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = readBotanicalForm(formData);
  if (!parsed.ok) {
    notice(parsed.error, { tab: "botanicals", edit: "new" });
  }

  const supabase = await createClient();
  const { error } = await supabase.from("botanicals").insert(botanicalWritePayload(parsed.data));
  if (error) {
    console.error("[admin/content] botanical create failed");
    notice(mapContentCmsError(error, "botanical"), { tab: "botanicals", edit: "new" });
  }

  revalidateHomeContent();
  notice("Botanical created.", { tab: "botanicals" });
}

/** Admin: update a botanical row. */
export async function updateBotanical(formData: FormData): Promise<void> {
  await requireAdmin();
  const idResult = parseContentUuid(formData.get("id"), "Choose a botanical.");
  if (!idResult.ok) {
    notice(idResult.error, { tab: "botanicals" });
  }
  const parsed = readBotanicalForm(formData);
  if (!parsed.ok) {
    notice(parsed.error, { tab: "botanicals", edit: idResult.id });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("botanicals")
    .update(botanicalWritePayload(parsed.data))
    .eq("id", idResult.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[admin/content] botanical update failed");
    notice(mapContentCmsError(error, "botanical"), { tab: "botanicals", edit: idResult.id });
  }
  if (!data) {
    notice("That botanical was not found.", { tab: "botanicals", edit: idResult.id });
  }

  revalidateHomeContent();
  notice("Botanical saved.", { tab: "botanicals" });
}

/** Admin: delete a botanical row. */
export async function deleteBotanical(formData: FormData): Promise<void> {
  await requireAdmin();
  const idResult = parseContentUuid(formData.get("id"), "Choose a botanical to delete.");
  if (!idResult.ok) {
    notice(idResult.error, { tab: "botanicals" });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("botanicals")
    .delete()
    .eq("id", idResult.id)
    .select("id");

  if (error) {
    console.error("[admin/content] botanical delete failed");
    notice(mapContentCmsError(error, "botanical"), { tab: "botanicals", edit: idResult.id });
  }
  if (!data?.length) {
    notice("That botanical was not found.", { tab: "botanicals" });
  }

  revalidateHomeContent();
  notice("Botanical deleted.", { tab: "botanicals" });
}

/** Admin: insert a craft step. */
export async function createCraftStep(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = readCraftForm(formData);
  if (!parsed.ok) {
    notice(parsed.error, { tab: "craft", edit: "new" });
  }

  const supabase = await createClient();
  const { error } = await supabase.from("craft_steps").insert(craftStepWritePayload(parsed.data));
  if (error) {
    console.error("[admin/content] craft create failed");
    notice(mapContentCmsError(error, "craft"), { tab: "craft", edit: "new" });
  }

  revalidateHomeContent();
  notice("Craft step created.", { tab: "craft" });
}

/** Admin: update a craft step. */
export async function updateCraftStep(formData: FormData): Promise<void> {
  await requireAdmin();
  const idResult = parseContentUuid(formData.get("id"), "Choose a craft step.");
  if (!idResult.ok) {
    notice(idResult.error, { tab: "craft" });
  }
  const parsed = readCraftForm(formData);
  if (!parsed.ok) {
    notice(parsed.error, { tab: "craft", edit: idResult.id });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("craft_steps")
    .update(craftStepWritePayload(parsed.data))
    .eq("id", idResult.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[admin/content] craft update failed");
    notice(mapContentCmsError(error, "craft"), { tab: "craft", edit: idResult.id });
  }
  if (!data) {
    notice("That craft step was not found.", { tab: "craft", edit: idResult.id });
  }

  revalidateHomeContent();
  notice("Craft step saved.", { tab: "craft" });
}

/** Admin: delete a craft step. */
export async function deleteCraftStep(formData: FormData): Promise<void> {
  await requireAdmin();
  const idResult = parseContentUuid(formData.get("id"), "Choose a craft step to delete.");
  if (!idResult.ok) {
    notice(idResult.error, { tab: "craft" });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("craft_steps")
    .delete()
    .eq("id", idResult.id)
    .select("id");

  if (error) {
    console.error("[admin/content] craft delete failed");
    notice(mapContentCmsError(error, "craft"), { tab: "craft", edit: idResult.id });
  }
  if (!data?.length) {
    notice("That craft step was not found.", { tab: "craft" });
  }

  revalidateHomeContent();
  notice("Craft step deleted.", { tab: "craft" });
}

/** Admin: insert an editorial page. */
export async function createEditorialPage(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = readEditorialForm(formData);
  if (!parsed.ok) {
    notice(parsed.error, { tab: "editorial", edit: "new" });
  }

  const supabase = await createClient();
  const { error } = await supabase.from("editorial_pages").insert(editorialWritePayload(parsed.data));
  if (error) {
    console.error("[admin/content] editorial create failed");
    notice(mapContentCmsError(error, "editorial"), { tab: "editorial", edit: "new" });
  }

  revalidateEditorialSlug(parsed.data.slug);
  notice("Editorial page created.", { tab: "editorial" });
}

/** Admin: update an editorial page (keyed by originalSlug). */
export async function updateEditorialPage(formData: FormData): Promise<void> {
  await requireAdmin();
  const original = parseContentSlug(formData.get("originalSlug"), "Choose an editorial page.");
  if (!original.ok) {
    notice(original.error, { tab: "editorial" });
  }
  const parsed = readEditorialForm(formData);
  if (!parsed.ok) {
    notice(parsed.error, { tab: "editorial", edit: original.slug });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("editorial_pages")
    .update(editorialWritePayload(parsed.data))
    .eq("slug", original.slug)
    .select("slug")
    .maybeSingle();

  if (error) {
    console.error("[admin/content] editorial update failed");
    notice(mapContentCmsError(error, "editorial"), { tab: "editorial", edit: original.slug });
  }
  if (!data) {
    notice("That editorial page was not found.", { tab: "editorial", edit: original.slug });
  }

  revalidateEditorialSlug(parsed.data.slug, original.slug);
  notice("Editorial page saved.", { tab: "editorial" });
}

/** Admin: delete an editorial page. */
export async function deleteEditorialPage(formData: FormData): Promise<void> {
  await requireAdmin();
  const slugResult = parseContentSlug(formData.get("slug"), "Choose an editorial page to delete.");
  if (!slugResult.ok) {
    notice(slugResult.error, { tab: "editorial" });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("editorial_pages")
    .delete()
    .eq("slug", slugResult.slug)
    .select("slug");

  if (error) {
    console.error("[admin/content] editorial delete failed");
    notice(mapContentCmsError(error, "editorial"), { tab: "editorial", edit: slugResult.slug });
  }
  if (!data?.length) {
    notice("That editorial page was not found.", { tab: "editorial" });
  }

  revalidateEditorialSlug(slugResult.slug);
  notice("Editorial page deleted.", { tab: "editorial" });
}
