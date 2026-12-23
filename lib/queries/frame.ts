import { formatAnnouncement } from "@/lib/announcement";
import { getProfile } from "@/lib/auth";
import { wisdomLinks } from "@/lib/navigation";
import { getCartCount } from "@/lib/queries/commerce";
import { createPublicClient } from "@/lib/supabase/public";
import type { HomeContent } from "@/lib/types";

export async function getFrame(): Promise<{
  announcement: string;
  footer: HomeContent["footer"];
  account: { name: string; email: string; desk: boolean } | null;
  cartCount: number;
}> {
  const supabase = createPublicClient();
  const [settingsResult, collectionsResult, profile, cartCount] = await Promise.all([
    supabase
      .from("store_settings")
      .select(
        "announcement, minimum_order_cents, footer_blurb, footer_origin_label, footer_origin, newsletter_title, newsletter_body",
      )
      .eq("id", 1)
      .single(),
    supabase.from("collections").select("name, slug").order("sort_order"),
    getProfile(),
    getCartCount(),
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
    account: profile
      ? { name: profile.full_name || "Your account", email: profile.email, desk: profile.role === "admin" }
      : null,
    cartCount,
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
