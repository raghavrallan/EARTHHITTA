import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { CACHE_TAG_HOME } from "@/lib/cache/public-catalog-tags";
import { createPublicClient } from "@/lib/supabase/public";
import type { Botanical, CraftStep } from "@/lib/types";

const philosophyExtra = z
  .object({
    quote: z.string().optional(),
    founder: z.string().optional(),
    role: z.string().optional(),
  })
  .passthrough();

export interface FormulationQuote {
  text: string;
  name: string;
  role: string;
}

export interface FormulationNotes {
  craft: {
    eyebrow: string;
    title: string;
    intro: string;
    steps: CraftStep[];
  } | null;
  botanicals: Botanical[];
  quote: FormulationQuote | null;
}

function namedInCopy(item: Botanical, hay: string): boolean {
  const name = item.name.toLowerCase();
  if (name.length >= 4 && hay.includes(name)) {
    return true;
  }
  const words = name.split(/\s+/).filter((word) => word.length >= 5);
  if (words.some((word) => hay.includes(word))) {
    return true;
  }
  const latin = item.latin.toLowerCase();
  if (latin.length >= 5 && hay.includes(latin)) {
    return true;
  }
  const genus = latin.split(/\s+/)[0] ?? "";
  return genus.length >= 5 && hay.includes(genus);
}

export async function getFormulationNotes(productText: string): Promise<FormulationNotes> {
  "use cache";
  cacheLife("days");
  cacheTag(CACHE_TAG_HOME);

  const supabase = createPublicClient();
  const [pagesResult, stepsResult, botanicalsResult] = await Promise.all([
    supabase.from("editorial_pages").select("slug, kicker, title, body, extra").in("slug", ["home-craft", "home-philosophy"]),
    supabase.from("craft_steps").select("step_number, title, body, icon, label, sort_order").order("sort_order"),
    supabase.from("botanicals").select("origin, name, latin, body, icon, sort_order").order("sort_order"),
  ]);

  if (pagesResult.error) {
    throw new Error(pagesResult.error.message);
  }
  if (stepsResult.error) {
    throw new Error(stepsResult.error.message);
  }
  if (botanicalsResult.error) {
    throw new Error(botanicalsResult.error.message);
  }

  const pages = pagesResult.data ?? [];
  const craftPage = pages.find((page) => page.slug === "home-craft");
  const philosophyPage = pages.find((page) => page.slug === "home-philosophy");
  const steps: CraftStep[] = (stepsResult.data ?? []).map((step) => ({
    number: step.step_number,
    title: step.title,
    body: step.body,
    icon: step.icon,
    label: step.label,
  }));

  const craft =
    steps.length === 0
      ? null
      : {
          eyebrow: craftPage?.kicker ?? "",
          title: craftPage?.title ?? "How a batch is made",
          intro: craftPage?.body ?? "",
          steps,
        };

  const hay = productText.toLowerCase();
  const botanicals: Botanical[] = (botanicalsResult.data ?? [])
    .map((item) => ({
      origin: item.origin,
      name: item.name,
      latin: item.latin,
      body: item.body,
      icon: item.icon,
    }))
    .filter((item) => namedInCopy(item, hay));

  const parsed = philosophyExtra.safeParse(philosophyPage?.extra ?? {});
  const fields = parsed.success ? parsed.data : {};
  const text = fields.quote?.trim() ?? "";
  const name = fields.founder?.trim() ?? "";
  const quote =
    text && name
      ? {
          text,
          name,
          role: fields.role?.trim() ?? "",
        }
      : null;

  return { craft, botanicals, quote };
}
