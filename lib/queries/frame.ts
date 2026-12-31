import { cacheLife, cacheTag } from "next/cache";
import { formatAnnouncement } from "@/lib/announcement";
import { CACHE_TAG_CATEGORIES, CACHE_TAG_HOME } from "@/lib/cache/public-catalog-tags";
import { wisdomLinks } from "@/lib/navigation";
import { createPublicClient } from "@/lib/supabase/public";
import type { HomeContent } from "@/lib/types";

/**
 * Public storefront chrome only (announcement + footer). Profile and cart count
 * stream via Suspense islands in StoreFrame so they do not block the shell.
 * Anon client only — safe under `"use cache"`.
 */
export async function getFrame(): Promise<{
  announcement: string;
  footer: HomeContent["footer"];
}> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_HOME, CACHE_TAG_CATEGORIES);

  const supabase = createPublicClient();
  const [settingsResult, collectionsResult] = await Promise.all([
    supabase
      .from("store_settings")
      .select(
        "announcement, minimum_order_cents, footer_blurb, footer_origin_label, footer_origin, newsletter_title, newsletter_body",
      )
      .eq("id", 1)
      .single(),
    supabase.from("collections").select("name, slug").order("sort_order"),
  ]);

  if (settingsResult.error || !settingsResult.data) {
    throw new Error(settingsResult.error?.message ?? "Shop settings are missing.");
  }
  if (collectionsResult.error || !collectionsResult.data) {
    throw new Error(collectionsResult.error?.message ?? "Collections are missing.");
  }

  const settings = settingsResult.data;
  return {
    announcement: formatAnnouncement(settings.announcement, settings.minimum_order_cents),
    footer: {
      blurb: settings.footer_blurb,
      originLabel: settings.footer_origin_label,
      origin: settings.footer_origin,
      columns: [
        {
          title: "Shop Formulations",
          links: collectionsResult.data.map((item) => ({
            label: item.name,
            href: `/shop/${item.slug}`,
          })),
        },
        { title: "Botanical Wisdom", links: wisdomLinks },
      ],
      newsletterTitle: settings.newsletter_title,
      newsletterBody: settings.newsletter_body,
    },
  };
}
