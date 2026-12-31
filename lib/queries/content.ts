import { cacheLife, cacheTag } from "next/cache";
import {
  CACHE_TAG_HOME,
  CACHE_TAG_JOURNAL,
  journalPostCacheTag,
} from "@/lib/cache/public-catalog";
import { createPublicClient } from "@/lib/supabase/public";

export async function getEditorial(slug: string) {
  "use cache";
  cacheLife("days");
  cacheTag(CACHE_TAG_HOME);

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
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_JOURNAL);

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
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_JOURNAL, journalPostCacheTag(slug));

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
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_JOURNAL);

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
