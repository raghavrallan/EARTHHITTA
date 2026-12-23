import { createPublicClient } from "@/lib/supabase/public";

export async function getEditorial(slug: string) {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("editorial_pages")
    .select("slug, kicker, title, subtitle, body, image_url, image_alt")
    .eq("slug", slug)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function listPosts() {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("journal_posts")
    .select("slug, category, title, author, excerpt, read_minutes, image_url, image_alt, published_at")
    .eq("published", true)
    .order("published_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function getPost(slug: string) {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("journal_posts")
    .select("slug, category, title, author, excerpt, body, read_minutes, image_url, image_alt, published_at")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function listRelatedPosts(excludeSlug: string, limit = 3) {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("journal_posts")
    .select("slug, category, title, excerpt, read_minutes, image_url, image_alt, published_at")
    .eq("published", true)
    .neq("slug", excludeSlug)
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}
