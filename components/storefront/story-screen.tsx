import Link from "next/link";
import { Icon } from "@/components/storefront/icon";
import { Photo } from "@/components/storefront/photo";
import { IMAGE_SIZES } from "@/lib/cwv-config";

export interface StoryEditorial {
  kicker: string;
  title: string;
  subtitle?: string | null;
  body: string;
  image_url?: string | null;
  image_alt?: string | null;
}

interface StoryScreenProps {
  page: StoryEditorial;
}

const HERO_IMAGE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBCpK1SVSUGBZYa8nqHRBxmittuE8mgwNr94FbVzwM85xqpQeqUzXKYcIRNF-Z9QCOG035_YZ3rPGfY99D1d61nZXBfyOZQ-b7Y4ENjogBCnoMpiWa_cNm708kKsvMeXFUDkvZ3HnjYm0sYifM61meX9L8hh4Do58PaMzVvnBacNPzSK-DtpACVHYCv5_B96Xi7BuvFPKaxgPZoIyFO_leR3p-XE5GwMqcBbypprkLm";

const KITCHEN_IMAGE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuAz5-DnEud0FO8Pi2WHeRAP7pLwP5FFkaXqxVq2MfcWW_Rpb4QhkUWGik_33x7lT7TgNE5ECHAONx3NH5lDIknW0ucu5X8m2UheBGSJ_VxIvglQXoppUraTHqoaTuqfBNhnclvW7IzK26WoA6zIxOUhzN-303xBOJKZqQff3NsMAFmdrZjjXU0ypZwm72A115opYnRaV-hWY_1l1_5jIouiTb2zGQOQHaCT3cXXo0Tp";

const STATS = [
  { value: "3", label: "Generations of Vaidyas" },
  { value: "40", label: "Vessels Per Brew Cap" },
  { value: "0%", label: "Commercial Additives" },
  { value: "100%", label: "Single-Origin Terroir" },
] as const;

const LAW_CARDS = [
  {
    icon: "science",
    title: "Botanical Integrity",
    contrast: "Raw Extractions vs. Silicones",
    body: "Industrial formulas lean on synthetic fillers and dimethicone for faux silkiness. We exclusively cold-press single-origin Kashmiri sweet almond and sesame oils.",
    stampIcon: "check_circle",
    stamp: "Our Brew: Cold Hand-Pressed",
  },
  {
    icon: "local_fire_department",
    title: "Temporal Respect",
    contrast: "28-Day Snehapaka vs. 30-Min High-Heat",
    body: "Factory reactors flash-cook compounds in 30 minutes. Our copper cauldrons simmer on low embers for 28 continuous days to draw lipophilic phyto-nutrients intact.",
    stampIcon: "check_circle",
    stamp: "Embers: 28 Days Slow Simmer",
  },
  {
    icon: "hourglass_top",
    title: "Vessel Preservation",
    contrast: "Violet Biophotonics vs. Stock Plastic",
    body: "We package strictly in Swiss biophotonic Miron violet glass that filters destructive light frequencies, naturally energizing botanical life for 18 months without preservatives.",
    stampIcon: "check_circle",
    stamp: "Glass: Hand-Sealed Violet",
  },
] as const;

const TERROIR = [
  {
    meta: "Altitude: 1,600m",
    place: "Pampore, Kashmir",
    name: "Mongra Grade-A Saffron",
    body: "Harvested during the fleeting October dawn frosts by third-generation saffron growers before direct sunlight dissipates its crocin potency.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuBgPUAiRh9rh-7ZfloaNDNx2Wfs9nSOdAhPHFAw3fziE7L7u3bh8uc3r93yJQBSW9h-lxsN32qFBNHIplMkk0FgasYBB4t3SjkpN_Ql27RIZLtZJ1p7-inwkWjU78rOGfxtmRoVLgS9pb2AemhpTMF6mdg5teaHGxhIr5Vmj7XEeWgFDfYfoyGrziaY4c5dao0OFoMY2D9KjgaznCzeGpE3A4AeIPBQ7W2UkgBgLXDd",
    imageAlt:
      "Pampore Kashmir purple saffron crocus fields under pristine Himalayan morning frost with soft sunlight breaking over mountain ridges",
  },
  {
    meta: "Rainfall: 1,400mm",
    place: "Marayoor, Western Ghats",
    name: "Sacred White Chandan",
    body: "Naturally fallen heartwood gathered from government-certified ethical forest conservancies, providing unrivaled cooling attributes.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuDT1QhTpLul4PqpFOB203D46u85EY4f3wjA0BIPwZ0FyxqbloFKWeQaaPb_bMra4ABH9GWB1-mQIhhBXS9HyaSEMhYjUA8NTI4PLezT-8jTAEYe4kxUkKDPAu3aBQ-jQ7LJzP_u9d1R8s56sQTpC_z5GzexIowUqWXhW5eU_ks-J5SDQhzD0iZ3J8s-N5Ypd4XrHW5Lp3U3YKp13sS2_ddjQk9NBycp5znSWmzCXpGt",
    imageAlt:
      "Marayoor Western Ghats ancient sandalwood grove surrounded by mist-laden tropical canopies and fertile red clay soil",
  },
  {
    meta: "Women Collective",
    place: "Uttarakhand Foothills",
    name: "Wild Rama & Krishna Tulsi",
    body: "Hand-gathered by self-governed Himalayan women's collectives, providing extraordinary cellular adaptogenic protection.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuAqhzAKfN8kN0iQrDnjsQ4PtIKn3p0vIqv9dbFywvqmTOVvQZw8-FHQi61SoHX9P_2M-b_ZkEdAY9-H5F77k0adHvmYzW1gdFxmArdjn2a93Y1PaCCgflYEg5TMJSxf4SEW-7URsL2fAJXmcY046kclyFpZ6TMEBIWXltP8qpGJn86G-6SlPac_Cn6uwCE4yyOawIPQRT6nodiotEM9xl6ukARzudlG2ZI-nz3JRlAM",
    imageAlt:
      "Uttarakhand mountain foothills lush green Rama and Krishna holy basil plants tended by Himalayan women in traditional attire",
  },
  {
    meta: "Desert Microclimate",
    place: "Pushkar, Rajasthan",
    name: "Steam-Distilled Gulab Petals",
    body: "Traditional deg-bhapka hydro-distillation of dawn-plucked Noorjahan damask roses, capturing pure aromatic cellular water.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuBkVyZMZTfCBKHljaho8lP_qUI5iPRwxL1oryTy2XtuCRD9W6c4_YCHycjqce0lCLMYkEgulkYaH8ZVK11eS4yWnjRYMUNVj5Gr6x0Atk-HgzhTQjHdoMWrq8cUXFM7jShlQ9u0t1tE3-BrZnDKS8Rnl48lBIg_XW9ck018BSyvRXjxhE86gkuM_kr2ka8113qDZTuY68sed03aoafu_FIGsUxkc7VGpJ9VP2CtA92R",
    imageAlt:
      "Pushkar desert oasis blooming damask rose gardens with heavy dew droplets at dawn illuminated by soft warm ambient light",
  },
] as const;

const NOTEBOOKS = [
  {
    volume: "Vol. II • Entry 14",
    date: "Dec 21, Solstice",
    title: "The Winter Solstice Brew of Kumkumadi",
    quote:
      "On the longest night, the temperature drops just enough in the courtyard for the goat’s milk and saffron decoction to achieve crystalline union without separating. Patience is our sole preservative.",
    stamp: "Archive Documented",
  },
  {
    volume: "Vol. III • Entry 29",
    date: "Vaidya Rationale",
    title: "Why Copper Cauldrons Calm Pitta Energy",
    quote:
      "Copper is an oligodynamic conductor. Simmering herbs in hammered copper alters the ionic charge of fatty lipids, allowing deeper penetration into the subdermal majja dhatu layer.",
    stamp: "Bio-Energetic Study",
  },
  {
    volume: "Vol. IV • Entry 42",
    date: "100-Times Washed",
    title: "The Sacred Geometry of Cold-Infused Ghee",
    quote:
      "Washed in copper plates with clean well water one hundred times. The texture transforms from heavy dairy fat to an ethereal, weightless cloud that melts instantly upon epidermal contact.",
    stamp: "Shata Dhauta Ghrita",
  },
] as const;

function EditorialBody({ body }: { body: string }) {
  const paragraphs = body.split(/\n\n+/).filter((paragraph) => paragraph.trim().length > 0);
  return (
    <div className="flex flex-col gap-4">
      {paragraphs.map((paragraph) => (
        <p key={paragraph.slice(0, 48)} className="font-body text-body-lg leading-relaxed text-on-surface-variant">
          {paragraph}
        </p>
      ))}
    </div>
  );
}

export function StoryScreen({ page }: StoryScreenProps) {
  const heroImage = page.image_url?.trim() ? page.image_url : HERO_IMAGE;
  const heroAlt =
    page.image_alt?.trim() ||
    "Sun-dappled ancestral courtyard sanctuary with copper vessels, clay amphorae, and sun-dried botanicals";
  const heroLede =
    page.subtitle?.trim() ||
    "We do not believe in industrial haste. We believe that when you touch a botanical with sacred patience, it surrenders its true living essence.";

  return (
    <div className="bg-surface">
      {/* 1. Hero with 4 stats */}
      <section className="bg-surface px-5 py-12 md:px-10 lg:px-16">
        <div className="mx-auto flex max-w-6xl flex-col gap-10">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <span className="font-body text-label uppercase text-secondary">
                {page.kicker || "Ancestral Provenance & Living Philosophy"}
              </span>
              <h1 className="mt-3 font-display text-[2.4rem] leading-[1.08] tracking-[-0.025em] text-primary sm:text-display">
                Born in a Kerala Courtyard. Rooted in Generations of Care.
              </h1>
              <p className="mt-4 max-w-xl font-body text-body-lg leading-relaxed text-on-surface-variant">
                {heroLede}
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-surface-container px-3 py-1.5">
                <Icon name="spa" className="text-[16px] text-secondary" />
                <span className="font-body text-label-sm uppercase text-primary">
                  ESTD. 1954 • Kerala & Kashmir Apothecary
                </span>
              </div>
            </div>
            <div className="relative h-64 w-full overflow-hidden rounded-2xl bg-surface-container shadow-sm lg:h-80 lg:max-w-md">
              <Photo src={heroImage} alt={heroAlt} sizes={IMAGE_SIZES.storyHero} preload />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {STATS.map((stat) => (
              <div key={stat.label} className="flex flex-col gap-1 rounded-lg bg-surface-low p-5">
                <span className="font-display text-headline-lg text-primary">{stat.value}</span>
                <span className="font-body text-label-sm uppercase tracking-widest text-on-surface-variant">
                  {stat.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Kerala kitchen — philosophy pattern */}
      <section className="bg-surface-container px-5 py-12 md:px-10 lg:px-16">
        <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-7">
            <span className="font-body text-label uppercase text-tertiary-container">
              Chapter I — The Awakening
            </span>
            <h2 className="font-display text-headline-lg leading-snug tracking-tight text-primary">
              A Kitchen That Smelled of Pure Sandalwood and Wild Honey.
            </h2>
            <p className="font-body text-body-lg leading-relaxed text-on-surface-variant">
              Earthhitta began not in a sterile laboratory, but beside a warm, brass-fired chulha in our ancestral
              home in Kerala. As children, our grandmother taught us to identify plants by their aromatic spirit
              before their taxonomic names. She insisted that medicine and skincare were fundamentally indivisible:
              wholesome nourishment for the soul, harvested with clean hands and devotional quietude.
            </p>
            {page.body.trim() ? <EditorialBody body={page.body} /> : null}
            <blockquote className="relative mt-2 overflow-hidden rounded-xl bg-surface-low p-6 shadow-sm">
              <span className="pointer-events-none absolute -top-4 right-4 font-display text-display text-primary/10">
                “
              </span>
              <p className="font-display text-headline-sm leading-relaxed text-primary italic">
                If you cannot eat it, child, it has no business touching your living skin.
              </p>
              <footer className="mt-4 flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-container font-display text-xs text-on-primary">
                  A
                </div>
                <div>
                  <p className="font-body text-label tracking-wide text-primary">Anita Bhalla</p>
                  <p className="font-body text-label-sm text-on-surface-variant">Founder</p>
                </div>
              </footer>
            </blockquote>
            <div className="mt-2 flex items-start gap-3 rounded-lg bg-surface p-4 shadow-sm">
              <Icon name="verified" className="mt-0.5 text-[20px] text-secondary" />
              <div>
                <p className="font-body text-label uppercase text-primary">Classical Ayurvedic Pharmacopoeia</p>
                <p className="mt-1 font-body text-body text-on-surface-variant">
                  Conforming strictly to the Charaka Samhita formulas.
                </p>
              </div>
            </div>
          </div>
          <div className="relative lg:col-span-5">
            <div className="overflow-hidden rounded-2xl bg-surface-high p-3 shadow-xl">
              <div className="relative h-[420px] overflow-hidden rounded-xl">
                <Photo
                  src={KITCHEN_IMAGE}
                  alt="Anita Bhalla, founder, in a courtyard hand grinding saffron in an ancient stone mortar"
                  sizes={IMAGE_SIZES.storySecondary}
                />
              </div>
            </div>
            {page.title ? (
              <div className="relative z-10 -mt-8 ml-6 inline-block rounded-lg bg-primary px-6 py-4 text-on-primary shadow-lg">
                <p className="font-display text-headline-md tracking-tight">{page.title}</p>
                <p className="font-body text-label-sm uppercase text-primary-fixed-dim">Workshop note</p>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* 3. Dark Law of 40 Vessels band */}
      <section className="relative overflow-hidden bg-primary px-5 py-12 text-on-primary md:px-10 lg:px-16">
        <div className="pointer-events-none absolute -right-20 -bottom-20 h-96 w-96 text-on-primary opacity-5">
          <svg className="h-full w-full" fill="currentColor" viewBox="0 0 200 200" aria-hidden="true">
            <path d="M100 0 C120 50 150 80 200 100 C150 120 120 150 100 200 C80 150 50 120 0 100 C50 80 80 50 100 0 Z" />
          </svg>
        </div>
        <div className="relative z-10 mx-auto flex max-w-6xl flex-col gap-10">
          <div className="max-w-3xl">
            <span className="font-body text-label uppercase text-primary-fixed-dim">
              Chapter II — Philosophy of Constraint
            </span>
            <h2 className="mt-2 font-display text-headline-lg tracking-tight">
              The Law of 40 Vessels: Why We Refuse to Scale.
            </h2>
            <p className="mt-4 font-body text-body-lg leading-relaxed text-primary-fixed-dim">
              The modern beauty industry is obsessed with 36-month shelf lives, automated high-heat flash emulsifiers,
              and planetary mega-warehouses. When you scorch botanicals at 200°C to chemically homogenize them, you
              extinguish their vital <em className="italic text-on-primary">prana</em> (life force). At Earthhitta, we
              cap every single formulation at exactly 40 hand-blown amber vessels per lunar cycle. We slow-infuse
              botanicals over 21 to 28 days atop gentle embers. Once batch 40 is claimed, that harvest is sealed until
              nature yields again.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {LAW_CARDS.map((card) => (
              <article
                key={card.title}
                className="flex flex-col justify-between gap-4 rounded-xl bg-primary-container/40 p-6 shadow-sm"
              >
                <div>
                  <Icon name={card.icon} className="text-[28px] text-primary-fixed" />
                  <h3 className="mt-3 font-display text-headline-sm text-on-primary">{card.title}</h3>
                  <p className="mt-1 font-body text-label uppercase tracking-wider text-on-primary-container">
                    {card.contrast}
                  </p>
                  <p className="mt-3 font-body text-body leading-relaxed text-primary-fixed-dim">{card.body}</p>
                </div>
                <div className="flex items-center gap-2 font-body text-label-sm uppercase tracking-wider text-primary-fixed">
                  <Icon name={card.stampIcon} className="text-[18px]" />
                  <span>{card.stamp}</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Terroir cards */}
      <section className="bg-surface-container px-5 py-12 md:px-10 lg:px-16">
        <div className="mx-auto flex max-w-6xl flex-col gap-10">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <span className="font-body text-label uppercase text-secondary">Chapter III — Sacred Geography</span>
              <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">
                Biodynamic Terroir & Direct Foraging Collectives.
              </h2>
            </div>
            <p className="max-w-md font-body text-body text-on-surface-variant">
              Ethical Sourcing Guarantee — We compensate indigenous forager cooperatives 35% above fair-trade market
              rates with zero intermediary brokers.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TERROIR.map((item) => (
              <article
                key={item.name}
                className="flex flex-col overflow-hidden rounded-xl bg-surface shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="relative h-44 overflow-hidden bg-surface-high">
                  <Photo src={item.image} alt={item.imageAlt} sizes={IMAGE_SIZES.storyTile} />
                </div>
                <div className="flex flex-1 flex-col gap-2 p-5">
                  <span className="font-body text-label-sm uppercase text-tertiary-container">{item.meta}</span>
                  <p className="font-body text-label-sm uppercase tracking-wider text-secondary">{item.place}</p>
                  <h3 className="font-display text-headline-sm text-primary">{item.name}</h3>
                  <p className="font-body text-body text-on-surface-variant">{item.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Founder notebooks */}
      <section className="bg-surface-low px-5 py-12 md:px-10 lg:px-16">
        <div className="mx-auto flex max-w-6xl flex-col gap-10">
          <div>
            <span className="font-body text-label uppercase text-secondary">Chapter IV — The Living Archives</span>
            <h2 className="mt-1 font-display text-headline-lg tracking-tight text-primary">
              Excerpts From The Founder’s Field Notebooks.
            </h2>
            <p className="mt-2 font-body text-body text-on-surface-variant">
              Notes by Anita Bhalla, founder of the Earthhitta workshop.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {NOTEBOOKS.map((note) => (
              <article
                key={note.title}
                className="flex flex-col justify-between gap-6 rounded-xl border border-outline-variant/40 bg-surface p-6 shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-body text-label-sm uppercase tracking-wider text-secondary">
                      {note.volume}
                    </span>
                    <span className="font-body text-label-sm text-on-surface-variant">{note.date}</span>
                  </div>
                  <h3 className="mt-4 font-display text-headline-sm text-primary">{note.title}</h3>
                  <p className="mt-4 font-display text-title leading-relaxed text-primary italic">“{note.quote}”</p>
                </div>
                <p className="font-body text-label-sm uppercase tracking-wider text-tertiary-container">{note.stamp}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Closing CTA — sanctuary pattern */}
      <section className="relative overflow-hidden bg-primary px-5 py-12 text-on-primary md:px-10 lg:px-16">
        <div className="pointer-events-none absolute -right-20 -bottom-20 h-96 w-96 text-on-primary opacity-5">
          <svg className="h-full w-full" fill="currentColor" viewBox="0 0 200 200" aria-hidden="true">
            <path d="M100 0 C120 50 150 80 200 100 C150 120 120 150 100 200 C80 150 50 120 0 100 C50 80 80 50 100 0 Z" />
          </svg>
        </div>
        <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center gap-4 text-center">
          <span className="inline-flex items-center gap-2 font-body text-label uppercase text-primary-fixed-dim">
            <Icon name="spa" className="text-[16px]" />
            A Daily Anointing
          </span>
          <h2 className="font-display text-headline-lg tracking-tight">Experience Wellness as an Act of Reverence.</h2>
          <p className="max-w-xl font-body text-body-lg text-primary-fixed-dim">
            Every bottle is hand-numbered, individually blended, and released in strict batches of 40. Claim a vessel
            from our present seasonal harvest.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/shop"
              className="inline-flex items-center justify-center rounded-[0.125rem] bg-tertiary-container px-8 py-3.5 font-body text-label uppercase tracking-[0.05em] text-on-tertiary-container shadow-md transition-colors hover:bg-tertiary"
            >
              Explore the Dispensary
            </Link>
            <Link
              href="/journal"
              className="group inline-flex items-center gap-2 px-4 py-3 font-body text-label uppercase tracking-[0.05em] text-primary-fixed hover:text-on-primary"
            >
              <span>Read Botanical Journal</span>
              <Icon
                name="arrow_forward"
                className="text-[16px] transition-transform duration-300 group-hover:translate-x-1"
              />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
