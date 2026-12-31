import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { formatAnnouncement } from "@/lib/announcement";
import { averageRating, collectionCountLabel } from "@/lib/catalog";
import {
  CACHE_TAG_CATEGORIES,
  CACHE_TAG_HOME,
  CACHE_TAG_JOURNAL,
  CACHE_TAG_PRODUCTS,
  CACHE_TAG_SEO,
} from "@/lib/cache/public-catalog-tags";
import { storeNavigation, wisdomLinks } from "@/lib/navigation";
import { CACHED_STOCK_PLACEHOLDER } from "@/lib/queries/live-stock";
import { createPublicClient } from "@/lib/supabase/public";
import type {
  BadgeTone,
  Botanical,
  CraftStep,
  HomeContent,
  JournalEntry,
  Product,
  Ritual,
  Testimonial,
} from "@/lib/types";

const heroExtra = z.object({
  provenance: z.string(),
  homegrown: z.string(),
  titleAccent: z.string(),
  primaryCta: z.string(),
  secondaryCta: z.string(),
  notes: z.array(
    z.object({
      icon: z.string(),
      label: z.string(),
      hideOnSmall: z.boolean().optional(),
    }),
  ),
  badgeTitle: z.string(),
  badgeBody: z.string(),
});

const philosophyExtra = z.object({
  titleAccent: z.string(),
  quote: z.string(),
  founder: z.string(),
  role: z.string(),
  stat: z.string(),
  statLabel: z.string(),
});

interface EditorialRow {
  slug: string;
  kicker: string;
  title: string;
  subtitle: string;
  body: string;
  image_url: string | null;
  image_alt: string;
  extra: unknown;
}

interface ProductRow {
  id: string;
  collection_id: string;
  slug: string;
  name: string;
  ritual: Ritual;
  latin: string;
  badge: string;
  badge_tone: BadgeTone;
  price_cents: number;
  stock: number;
  summary: string;
  image_url: string;
  image_alt: string;
}

interface ReviewRow {
  body: string;
  location: string;
  reviewer: string;
  product_name: string;
  rating: number;
}

function fail(label: string, message: string | undefined): never {
  throw new Error(message ?? `Could not load ${label}.`);
}

function editorial(rows: EditorialRow[], slug: string): EditorialRow {
  const row = rows.find((item) => item.slug === slug);
  if (!row) {
    fail(slug, `The ${slug} page has not been published.`);
  }
  return row;
}

function toProduct(row: ProductRow, ratings: { rating: number }[]): Product {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    priceCents: row.price_cents,
    ritual: row.ritual,
    latin: row.latin,
    badge: row.badge,
    badgeTone: row.badge_tone,
    rating: averageRating(ratings),
    reviewCount: ratings.length,
    summary: row.summary,
    image: row.image_url,
    imageAlt: row.image_alt,
    // Cached home never carries live shelf units — overlay via live-stock.
    stock: CACHED_STOCK_PLACEHOLDER,
    collectionId: row.collection_id,
  };
}

export async function getHomeContent(): Promise<HomeContent> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_HOME, CACHE_TAG_PRODUCTS, CACHE_TAG_CATEGORIES, CACHE_TAG_JOURNAL);

  const supabase = createPublicClient();
  const [settingsResult, pagesResult, collectionsResult, stepsResult, productsResult, botanicalsResult, postsResult, reviewsResult, ratingsResult] =
    await Promise.all([
      supabase.from("store_settings").select("*").eq("id", 1).single(),
      supabase.from("editorial_pages").select("*"),
      supabase.from("collections").select("*").order("sort_order"),
      supabase.from("craft_steps").select("*").order("sort_order"),
      supabase
        .from("products")
        .select(
          "id, collection_id, slug, name, ritual, latin, badge, badge_tone, price_cents, stock, summary, image_url, image_alt",
        )
        .eq("published", true)
        .order("sort_order"),
      supabase.from("botanicals").select("*").order("sort_order"),
      supabase
        .from("journal_posts")
        .select("slug, category, title, author, excerpt, read_minutes, image_url, image_alt")
        .eq("published", true)
        .order("published_at", { ascending: false })
        .limit(3),
      supabase.rpc("list_reviews", { p_product: null, p_limit: 3 }),
      supabase.rpc("review_rating_rows"),
    ]);

  if (settingsResult.error || !settingsResult.data) {
    fail("shop settings", settingsResult.error?.message);
  }
  if (pagesResult.error || !pagesResult.data) fail("pages", pagesResult.error?.message);
  if (collectionsResult.error || !collectionsResult.data) {
    fail("collections", collectionsResult.error?.message);
  }
  if (stepsResult.error || !stepsResult.data) fail("craft", stepsResult.error?.message);
  if (productsResult.error || !productsResult.data) fail("products", productsResult.error?.message);
  if (botanicalsResult.error || !botanicalsResult.data) {
    fail("botanicals", botanicalsResult.error?.message);
  }
  if (postsResult.error || !postsResult.data) fail("journal", postsResult.error?.message);
  if (reviewsResult.error || !reviewsResult.data) fail("reviews", reviewsResult.error?.message);
  if (ratingsResult.error || !ratingsResult.data) fail("ratings", ratingsResult.error?.message);

  const settings = settingsResult.data;
  const pages = pagesResult.data as EditorialRow[];
  const ratingsByProduct = new Map<string, { rating: number }[]>();
  for (const rating of ratingsResult.data) {
    const list = ratingsByProduct.get(rating.product_id) ?? [];
    list.push({ rating: rating.rating });
    ratingsByProduct.set(rating.product_id, list);
  }
  const products = (productsResult.data as ProductRow[]).map((row) =>
    toProduct(row, ratingsByProduct.get(row.id) ?? []),
  );
  const hero = editorial(pages, "home-hero");
  const philosophy = editorial(pages, "home-philosophy");
  const collectionsCopy = editorial(pages, "home-collections");
  const craftCopy = editorial(pages, "home-craft");
  const dispensary = editorial(pages, "home-dispensary");
  const botanicalsCopy = editorial(pages, "home-botanicals");
  const reflections = editorial(pages, "home-reflections");
  const journalCopy = editorial(pages, "home-journal");
  const heroFields = heroExtra.parse(hero.extra);
  const philosophyFields = philosophyExtra.parse(philosophy.extra);

  if (!hero.image_url || !philosophy.image_url) {
    fail("home images", "The home page is missing a photograph.");
  }

  const botanicals: Botanical[] = botanicalsResult.data.map((item) => ({
    origin: item.origin,
    name: item.name,
    latin: item.latin,
    body: item.body,
    icon: item.icon,
  }));

  const steps: CraftStep[] = stepsResult.data.map((item) => ({
    number: item.step_number,
    title: item.title,
    body: item.body,
    icon: item.icon,
    label: item.label,
  }));

  const journal: JournalEntry[] = postsResult.data.map((item) => ({
    slug: item.slug,
    category: item.category,
    title: item.title,
    author: item.author ?? null,
    excerpt: item.excerpt,
    readTime: `${item.read_minutes} Min Read`,
    image: item.image_url,
    imageAlt: item.image_alt,
  }));

  const quotes: Testimonial[] = (reviewsResult.data as ReviewRow[]).map((item) => ({
    quote: item.body,
    name: item.reviewer || "Ritualist",
    place: item.location || "Ritualist",
    product: item.product_name,
    rating: item.rating,
  }));

  return {
    announcement: formatAnnouncement(settings.announcement, settings.minimum_order_cents),
    navigation: storeNavigation,
    hero: {
      provenance: heroFields.provenance,
      homegrown: heroFields.homegrown,
      title: hero.title,
      titleAccent: heroFields.titleAccent,
      lede: hero.body,
      primaryCta: heroFields.primaryCta,
      secondaryCta: heroFields.secondaryCta,
      notes: heroFields.notes,
      badgeTitle: heroFields.badgeTitle,
      badgeBody: heroFields.badgeBody,
      image: hero.image_url,
      imageAlt: hero.image_alt,
    },
    philosophy: {
      eyebrow: philosophy.kicker,
      title: philosophy.title,
      titleAccent: philosophyFields.titleAccent,
      body: philosophy.body,
      quote: philosophyFields.quote,
      founder: philosophyFields.founder,
      role: philosophyFields.role,
      stat: philosophyFields.stat,
      statLabel: philosophyFields.statLabel,
      image: philosophy.image_url,
      imageAlt: philosophy.image_alt,
    },
    collections: {
      eyebrow: collectionsCopy.kicker,
      title: collectionsCopy.title,
      intro: collectionsCopy.body,
      items: collectionsResult.data.map((item) => {
        const count = products.filter((product) => product.collectionId === item.id).length;
        return {
          eyebrow: item.eyebrow,
          title: item.name,
          description: item.description,
          cta: collectionCountLabel(count),
          href: `/shop/${item.slug}`,
          image: item.image_url,
          imageAlt: item.image_alt,
        };
      }),
    },
    craft: {
      eyebrow: craftCopy.kicker,
      title: craftCopy.title,
      intro: craftCopy.body,
      steps,
    },
    dispensary: {
      eyebrow: dispensary.kicker,
      title: dispensary.title,
      products,
    },
    botanicals: {
      eyebrow: botanicalsCopy.kicker,
      title: botanicalsCopy.title,
      intro: botanicalsCopy.body,
      items: botanicals,
    },
    reflections: {
      eyebrow: reflections.kicker,
      title: reflections.title,
      items: quotes,
    },
    journal: {
      eyebrow: journalCopy.kicker,
      title: journalCopy.title,
      items: journal,
    },
    sanctuary: {
      eyebrow: settings.sanctuary_eyebrow,
      title: settings.sanctuary_title,
      body: settings.sanctuary_body,
      note: settings.sanctuary_note,
    },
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

export async function getSeo(path: string): Promise<{ title: string; description: string } | null> {
  "use cache";
  cacheLife("days");
  cacheTag(CACHE_TAG_SEO);

  const supabase = createPublicClient();
  const { data } = await supabase
    .from("seo_entries")
    .select("title, description")
    .eq("path", path)
    .maybeSingle();
  return data;
}
