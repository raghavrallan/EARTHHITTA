export type CollectionSlug = "teas" | "face-oils-ubtans" | "hair-lip";

export interface CollectionStat {
  value: string;
  label: string;
}

export interface CollectionValueCard {
  icon: string;
  title: string;
  body: string;
  meta: string;
}

export interface CollectionFlavorNote {
  title: string;
  botanicals: string;
  character: string;
  note: string;
}

export interface CollectionBotanical {
  origin: string;
  name: string;
  latin: string;
  body: string;
}

export interface CollectionRitualStep {
  number: string;
  icon: string;
  title: string;
  body: string;
  meta: string;
}

export interface CollectionBrandPoint {
  icon: string;
  title: string;
  body: string;
}

export interface CollectionPageCopy {
  heroAccent: string;
  primaryCta: string;
  secondaryCta: string;
  imageCaption: string;
  stats: CollectionStat[];
  valuesEyebrow: string;
  valuesTitle: string;
  valuesIntro: string;
  values: CollectionValueCard[];
  gridEyebrow: string;
  gridTitle: string;
  gridIntro: string;
  storyEyebrow: string;
  storyTitle: string;
  storyIntro: string;
  flavors?: CollectionFlavorNote[];
  botanicals?: CollectionBotanical[];
  ritualEyebrow: string;
  ritualTitle: string;
  ritualIntro: string;
  ritualSteps: CollectionRitualStep[];
  brandEyebrow: string;
  brandTitle: string;
  brandIntro?: string;
  brandPoints: CollectionBrandPoint[];
  faqEyebrow: string;
  faqIntro: string;
}

const teas: CollectionPageCopy = {
  heroAccent: "A Gentle Ritual in Every Sip.",
  primaryCta: "Explore herbal teas",
  secondaryCta: "The flavor rationale",
  imageCaption: "Alchemised with Single-Estate Holy Tulsi, Kashmiri Cardamom & Wild Flora",
  stats: [
    { value: "100%", label: "Whole Leaf & Bloom" },
    { value: "Zero", label: "Synthetic Essences" },
    { value: "Solar", label: "Dried Batches" },
  ],
  valuesEyebrow: "Holistic Rationale",
  valuesTitle: "More Than Just a Cup of Tea.",
  valuesIntro:
    "Commercial tea manufacturing has reduced sacred adaptogens to shredded dust. At EARTHHITTA, our infusion craft preserves the vital cellular integrity of Ayurvedic plants, unlocking their slow, meditative complexity.",
  values: [
    {
      icon: "psychiatry",
      title: "Natural Botanical Ingredients",
      body: "100% whole leaf, uncut bark, and intact sun-dried petals. Zero synthetic flavour oils, carrier agents, or chemical preservatives ever touch our vessels.",
      meta: "100% Raw Wildcraft",
    },
    {
      icon: "balance",
      title: "Thoughtful Flavour Architecture",
      body: "Harmonious equilibrium of astringent, sweet, bitter, and soothing Ayurvedic rasas. Every profile is calibrated to unfold in distinct top, middle, and lingering base notes.",
      meta: "Tri-Doshic Synergy",
    },
    {
      icon: "timelapse",
      title: "Everyday Tea Rituals",
      body: "Transforming the rushed morning habit into restorative Ayurvedic dinacharya. A deliberate pause to steady the vagus nerve and clarify sensory perception.",
      meta: "Morning to Twilight",
    },
    {
      icon: "cloud_sync",
      title: "Small-Batch Preparation",
      body: "Hand-blended in capped batches of no more than 40 units at our Himalayan outpost. Sealing the volatile aromatic terpenes before oxidative degradation can occur.",
      meta: "Max 40 Tins / Run",
    },
  ],
  gridEyebrow: "Active Dispensary",
  gridTitle: "Herbal Tisane Dispensary",
  gridIntro: "Strictly single-estate herbal formulas. Non-caffeinated botanical infusions.",
  storyEyebrow: "Authentic Herbal Palettes",
  storyTitle: "Naturally Complex. Beautifully Balanced.",
  storyIntro:
    "Every formula honors the Ayurvedic doctrine of Rasa-Virya-Vipaka (Taste, Potency, and Post-Digestive Effect).",
  flavors: [
    {
      title: "Tangy & Refreshing",
      botanicals: "Ruby Wild Hibiscus, Sun-Dried Amla & Dried Pomegranate Peel",
      character: "Crisp cranberry-like acidity, uplifting citrus top notes, thirst-quenching clean finish that cools Pitta metabolic warmth.",
      note: "Optimal for Midday Heat",
    },
    {
      title: "Subtly Sweet",
      botanicals: "Mountain Chamomile, Rose Petals & Soft Cardamom",
      character: "Honeyed floral lift with a gentle spice finish that settles evening Vata without heaviness.",
      note: "Twilight Cup",
    },
    {
      title: "Gentle & Savoury",
      botanicals: "Ginger Root, Ceylon Cinnamon, Fennel & Clove",
      character: "Warming spicy-sweet decoction that kindles metabolic fire and softens digestive tension.",
      note: "Dawn Agni Support",
    },
  ],
  ritualEyebrow: "Ayurvedic Dinacharya",
  ritualTitle: "Make Every Sip a Moment.",
  ritualIntro:
    "Ayurvedic wisdom honors the art of preparation as deeply as the consumption itself. Turn your simple kettle and vessel into an anchor of daily mindfulness.",
  ritualSteps: [
    {
      number: "01",
      icon: "spa",
      title: "Choose Your Blend",
      body: "Listen to your body’s doshic rhythm and the cadence of the day: warming agni at dawn, cooling nectar at midday, grounding tisane at twilight.",
      meta: "Attunement with daily cycle",
    },
    {
      number: "02",
      icon: "scale",
      title: "Measure Your Tea",
      body: "Spoon one generous teaspoon of whole, uncut leaves into your vessel, noticing the vivid aromatics, dry crackle, and intact botanical flowers.",
      meta: "3g Whole Leaf per 250ml",
    },
    {
      number: "03",
      icon: "water_drop",
      title: "Brew Mindfully",
      body: "Pour fresh spring water heated just shy of boiling (85°C–90°C). Cover closely to lock in volatile terpene vapor, steeping unhurriedly for 5 to 7 minutes.",
      meta: "85°C Covered // 5–7 mins",
    },
    {
      number: "04",
      icon: "self_improvement",
      title: "Enjoy Your Cup",
      body: "Sit with the vessel before the first sip. Let the steam rise, then drink while the cup is still warm enough to hold your attention.",
      meta: "One unhurried cup",
    },
  ],
  brandEyebrow: "The Dispensary Oath",
  brandTitle: "Thoughtfully Blended, Never Rushed.",
  brandPoints: [
    {
      icon: "eco",
      title: "Whole Botanicals Only",
      body: "We never use dusty tea fannings or bag remnants. Our tins preserve intact whole flower heads, uncrushed seed pods, and hand-cut roots that unfurl naturally in warm spring water.",
    },
    {
      icon: "park",
      title: "Seasonally Foraged",
      body: "Directly sourced from pesticide-free smallholder family estates in the Himalayas, Western Ghats, and Kashmir. Harvesting strictly aligned with lunar and seasonal astrological cycles.",
    },
    {
      icon: "wb_sunny",
      title: "Solar-Dried & Hand-Packed",
      body: "Gently dehydrated beneath filtered shade and natural sunlight rather than industrial high-heat kilns. This seals subtle volatile terpenes and sacred phyto-compounds in their living state.",
    },
  ],
  faqEyebrow: "Botanical Inquiries",
  faqIntro: "Everything you need to know about our sourcing, storage, and conscious steeping rituals.",
};

const face: CollectionPageCopy = {
  heroAccent: "Ancient Rituals. Thoughtfully Reimagined.",
  primaryCta: "Explore skincare",
  secondaryCta: "View curing ledger",
  imageCaption: "Slow-infused in unglazed terracotta with wild saffron & forest herbs",
  stats: [
    { value: "03", label: "Diurnal Solar Cycles" },
    { value: "Zero", label: "Synthetic Stabilizers" },
    { value: "100%", label: "Single-Estate Botanicals" },
  ],
  valuesEyebrow: "Time-Honored Snehapaka",
  valuesTitle: "Beauty Rooted in Tradition.",
  valuesIntro:
    "True botanical efficacy honors biological time. Our lipid infusions mirror ancient Ayurvedic protocols recorded in the Charaka Samhita, converting dense herbs into dermal bio-identicals.",
  values: [
    {
      icon: "sunny",
      title: "The Slow Infusion Method",
      body: "Unlike industrial skincare cooked with violent flash-boiling, our oils steep in heavy bronze urulis under low wood embers, maturing over multiple solar and lunar phases to preserve fragile phytonutrients.",
      meta: "03 Lunar Phases Curing",
    },
    {
      icon: "water_drop",
      title: "Living Skin Affinity",
      body: "Every preparation relies on cold-pressed sesame, sweet almond, and botanical lipid carriers that closely resemble the molecular chain of healthy human sebum for instantaneous cellular absorption without occlusion.",
      meta: "Bio-Identical Sebum Affinity",
    },
    {
      icon: "self_improvement",
      title: "Reverence for the Senses",
      body: "We reject clinical desensitization. The grounding fragrance of raw sandalwood, the warm amber glow of saffron, and the cool touch of stone ground herbs transform skincare from routine into mindful prayer.",
      meta: "Transformative Sensory Embodiment",
    },
  ],
  gridEyebrow: "Liquid Gold of Ayurveda",
  gridTitle: "Botanical Oils, Thoughtfully Crafted.",
  gridIntro:
    "Capped micro-batches hand-pressed in bronze urulis and cured in unglazed terracotta amphorae. Hand-numbered bottles sealed with raw wax.",
  storyEyebrow: "Sacred Materia Medica",
  storyTitle: "Sacred Botanicals of the Ayurvedic Codex.",
  storyIntro:
    "Honoring revered botanicals in their unadulterated wholeness, harvested in harmony with regional seasons and traditional planetary hours.",
  botanicals: [
    {
      origin: "Pampore, Kashmir",
      name: "Kashmiri Saffron",
      latin: "Kumkuma (Crocus Sativus)",
      body: "Sourced from the alluvial plateaus of Pampore. Hand-plucked stigmas prized for intense crocin potency and cellular luminosity.",
    },
    {
      origin: "Pushkar, Rajasthan",
      name: "Damask Rose",
      latin: "Taruni (Rosa Damascena)",
      body: "Wild harvested at dawn in Rajasthan when volatile geraniol content peaks. Calms acute inflammation and balances cellular moisture.",
    },
    {
      origin: "Marayoor, Kerala",
      name: "Mysore Sandalwood",
      latin: "Chandan (Santalum Album)",
      body: "Ethically cultivated vintage heartwood. Distinctive cooling aroma that clarifies thoughts and pacifies reactive dermal heat.",
    },
    {
      origin: "Western Ghats",
      name: "Wild Kasturi Turmeric",
      latin: "Curcuma Aromatica",
      body: "Sun-ripened kasturi turmeric milled for golden radiance without the harsh staining of common culinary root.",
    },
  ],
  ritualEyebrow: "12 Minutes Recommended Daily",
  ritualTitle: "Slow Down. Care for Your Skin.",
  ritualIntro: "A tactile, unhurried skincare ritual designed to restore equilibrium to both epidermis and prana.",
  ritualSteps: [
    {
      number: "01",
      icon: "spa",
      title: "Cleanse with Botanical Ubtan",
      body: "Blend a teaspoon of dry herbal ubtan with raw spring water or pure floral hydrosol into a silky paste. Gently massage in upward circular movements.",
      meta: "2 Minutes • Exfoliate",
    },
    {
      number: "02",
      icon: "air",
      title: "Awaken with Warm Steam",
      body: "Press a warm, damp organic khadi cloth over the face for three deep, grounding breaths to open pores and soften botanical residues.",
      meta: "3 Deep Inhalations",
    },
    {
      number: "03",
      icon: "opacity",
      title: "Dispense the Elixir",
      body: "Warm 3–4 drops of hand-crafted botanical face oil between palms, activating the subtle aromatic terpenes before resting palms over face.",
      meta: "3-4 Drops • Warm in Palms",
    },
    {
      number: "04",
      icon: "self_improvement",
      title: "Sculpt & Ground",
      body: "Gently sweep upwards along jawline, cheekbones, and forehead with conscious finger pressure or a Kansa wand, dedicating this moment to stillness.",
      meta: "5 Minutes • Lymphatic Flow",
    },
  ],
  brandEyebrow: "Apothecary Craft",
  brandTitle: "Hand-Poured in Small Runs. Never Compromised.",
  brandIntro:
    "Every earthen batch is numbered by harvest month and sealed immediately against light degradation. No industrial silicones, no synthetic emulsifiers, no mineral oil fillers. Just living botanicals harvested in rhythm with the land.",
  brandPoints: [
    {
      icon: "science",
      title: "Biophotonic Glass",
      body: "Filters destructive spectrum wavelengths to naturally preserve active enzymes.",
    },
    {
      icon: "psychiatry",
      title: "Terracotta Cured",
      body: "Micro-porous clay breathes vital mineral balance into dense lipid infusions.",
    },
    {
      icon: "verified",
      title: "Batch Numbered",
      body: "Each vessel is sealed against light degradation and logged to its harvest month.",
    },
  ],
  faqEyebrow: "Apothecary Guidance",
  faqIntro: "Insight into Ayurvedic lipid compatibility, unadulterated preservation, and ritual application.",
};

const hair: CollectionPageCopy = {
  heroAccent: "Nature’s Care, From Root to Smile.",
  primaryCta: "Explore hair & lip care",
  secondaryCta: "Our artisanal infusion oath",
  imageCaption: "TERROIR SPECIMEN NO. 05: Wild Amla & Bhringraj Scalp Elixir with Damask Rose Lip Nectar.",
  stats: [
    { value: "14", label: "Diurnal Solar Cycles" },
    { value: "0%", label: "Petroleum & Silicones" },
    { value: "100%", label: "Single-Estate Kokum" },
  ],
  valuesEyebrow: "Philosophy of Care",
  valuesTitle: "Everyday Care, Naturally.",
  valuesIntro:
    "In an era of instant synthetic gloss and silicone occlusives, Earthhitta reclaims the patient logic of classical dinacharya. We harvest living Ayurvedic botanicals at solar noon, macerate them without haste, and pour only forty vessels at a time.",
  values: [
    {
      icon: "spa",
      title: "Crown & Follicle Biomimicry",
      body: "Potent botanical lipids that mirror your scalp’s natural sebum, delivering deep micronutrients directly to dormant roots without synthetic occlusives or suffocating silicones.",
      meta: "Hair Vitality Standard",
    },
    {
      icon: "eco",
      title: "Pure Kokum & Beeswax Alchemy",
      body: "Hand-clarified virgin oils and unrefined forest honeycomb wax create a breathable, cushiony moisture seal that restores cracked lips without petrochemical dependency.",
      meta: "Labial Purity Standard",
    },
    {
      icon: "self_improvement",
      title: "Unhurried Sensory Dinacharya",
      body: "Grounding daily moments of rhythmic scalp acupressure and delicate floral lip conditioning that soothe nervous tension and awaken your vital prana.",
      meta: "Mindful Daily Ritual",
    },
  ],
  gridEyebrow: "Scalp & Strand Remedies",
  gridTitle: "Rooted in Botanical Nourishment.",
  gridIntro:
    "Handcrafted preparations utilizing single-origin herbal extracts, time-tested oiling rituals, and protective biophotonic amber glass to preserve bio-potency.",
  storyEyebrow: "Harvest Archive",
  storyTitle: "Small Batches. Personal Care.",
  storyIntro:
    "We do not believe in industrial high-shear vats or rapid thermal processing. Every batch of our scalp elixirs and lip butters is limited to forty vessels, monitored patiently by hand.",
  botanicals: [
    {
      origin: "Western Ghats",
      name: "Bhringraj",
      latin: "Eclipta Alba",
      body: "False daisy leaves solar-macerated for crown vitality and cooling pitta relief at the scalp.",
    },
    {
      origin: "Coastal Forests",
      name: "Kokum Butter",
      latin: "Garcinia Indica",
      body: "Wild-harvested raw seed butter that cushions lips without petroleum occlusion.",
    },
    {
      origin: "Pushkar Gardens",
      name: "Damask Rose",
      latin: "Rosa Damascena",
      body: "Dawn-picked petals for a natural rose hue and calming labial hydration.",
    },
  ],
  ritualEyebrow: "The Ayurvedic Dinacharya",
  ritualTitle: "Mindful Care from Root to Smile.",
  ritualIntro:
    "A tranquil, four-step cadence designed to restore balance to your crown chakra and provide comforting hydration to your lips.",
  ritualSteps: [
    {
      number: "01",
      icon: "spa",
      title: "Crown Awakening",
      body: "Warm 1–2 droppers of Bhringraj Elixir between palms. Inhale the woody earthy aroma, then massage into roots with circular fingertip pressure.",
      meta: "3-5 Minutes",
    },
    {
      number: "02",
      icon: "brush",
      title: "Wooden Comb Glide",
      body: "Slowly glide a wide-tooth neem wood comb from scalp to tips. This distributes the cold-pressed lipids evenly while soothing cranial tension.",
      meta: "Distribute Evenly",
    },
    {
      number: "03",
      icon: "water_drop",
      title: "Labial Polishing",
      body: "Dampen a soft organic khadi cloth with warm water. Softly buff your lips in small concentric circles to clear dry micro-flakes and stimulate circulation.",
      meta: "Warm Water Cloth",
    },
    {
      number: "04",
      icon: "favorite",
      title: "Petal-Soft Sealing",
      body: "Press a small dab of Damask Rose & Kokum butter directly into the lip cushion. The unrefined beeswax forms a breathable botanical barrier.",
      meta: "All-Day Supple Feel",
    },
  ],
  brandEyebrow: "Crafted by Hand",
  brandTitle: "Guided by Ancient Rhythms.",
  brandPoints: [
    {
      icon: "wb_sunny",
      title: "Solar & Terracotta Infusion",
      body: "Whole herbs steeped over 14 diurnal days under ambient natural sunlight to activate plant compounds without scorching.",
    },
    {
      icon: "block",
      title: "Zero Synthetic Petroleum",
      body: "No mineral oils, paraffin waxes, or chemical fragrances ever touch our pots. Every base is strictly edible-grade botanical fat.",
    },
    {
      icon: "recycling",
      title: "Recyclable Amber Glass & Brass Tins",
      body: "Heavy-weight biophotonic glass and traditional hand-lathed brass tins designed for timeless vanity display and lifetime refills.",
    },
  ],
  faqEyebrow: "Apothecary Guidance",
  faqIntro: "Everything you need to know about our botanical scalp and lip remedies.",
};

const bySlug: Record<CollectionSlug, CollectionPageCopy> = {
  teas,
  "face-oils-ubtans": face,
  "hair-lip": hair,
};

export function isCollectionSlug(slug: string): slug is CollectionSlug {
  return slug === "teas" || slug === "face-oils-ubtans" || slug === "hair-lip";
}

export function collectionPageCopy(slug: string): CollectionPageCopy | null {
  if (!isCollectionSlug(slug)) {
    return null;
  }
  return bySlug[slug];
}

/** Split `/pages/faq` body paragraphs into question / answer pairs. */
export function faqEntriesFromBody(body: string): { question: string; answer: string }[] {
  const paragraphs = body
    .split(/\n\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const entries: { question: string; answer: string }[] = [];
  for (const paragraph of paragraphs) {
    const mark = paragraph.indexOf("?");
    if (mark === -1) {
      continue;
    }
    const question = paragraph.slice(0, mark + 1).trim();
    const answer = paragraph.slice(mark + 1).trim();
    if (question && answer) {
      entries.push({ question, answer });
    }
  }
  return entries;
}
