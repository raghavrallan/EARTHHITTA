export type ProductCategory = 'Skincare' | 'Teas' | 'Hair & Lip';

export interface ProductVariant {
  id: string;
  label: string;
  volume: string;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  botanicalName: string;
  category: ProductCategory;
  badgeLabel: string;
  badgeTone: 'primary' | 'secondary' | 'tertiary';
  shortVolume: string;
  price: number;
  rating: number;
  reviewCount: number;
  shortDescription: string;
  fullDescription: string;
  ritualUsage: string;
  doshaAffinity: string;
  keyBotanicals: string[];
  batchNumber: string;
  unitsRemaining: number;
  imageUrl: string;
  imageAlt: string;
  variants: ProductVariant[];
}

export interface RitualCollection {
  id: string;
  title: string;
  kicker: string;
  description: string;
  countLabel: string;
  filterCategory: ProductCategory;
  imageUrl: string;
  imageAlt: string;
}

export interface CraftsmanshipStep {
  step: string;
  title: string;
  description: string;
  tag: string;
  iconName: 'sprout' | 'flask' | 'hash' | 'recycle';
}

export interface BotanicalMonograph {
  id: string;
  name: string;
  latinName: string;
  origin: string;
  summary: string;
  harvestWindow: string;
  extractionMethod: string;
  phytonutrients: string;
  ayurvedicAction: string;
  relatedProductIds: string[];
  iconName: 'flower' | 'trees' | 'leaf' | 'sparkles' | 'wheat';
}

export interface Testimonial {
  id: string;
  quote: string;
  author: string;
  location: string;
  productLabel: string;
  productId: string;
}

export interface JournalArticle {
  id: string;
  category: string;
  readTime: string;
  title: string;
  excerpt: string;
  author: string;
  publishedDate: string;
  imageUrl: string;
  imageAlt: string;
  paragraphs: string[];
  featuredProductId: string;
}

export interface PolicyDoc {
  id: 'shipping' | 'faq' | 'privacy' | 'terms' | 'contact';
  title: string;
  subtitle: string;
  sections: { heading: string; body: string }[];
}

export const BRAND_IMAGES = {
  logo: 'https://lh3.googleusercontent.com/aida/ALJJyrBTQiOSO1tJgtlDzpA72RnVNiNZwps-Q1DqeErSnYHO0Mtny64XTI0hLGugYEtEySRN8eyXQWPw8kaRX9z2gt8KPa83SfJL2q8-jiPMFf6R_pcBT07mIvwolOIAuhdBv2sRkYar5Ij9shOxeXoY-gXYdwmN09vzrchQPBL44vJjx-3HYceYeoF_9firDg1HLQjX8idzJvm9URZd9JzQNE4unLLdHTmPoBNZeSg4SJpY1Q',
  hero: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBisj11geeD-wcI9zqRV9jPg0zCDfPIqDX50Xo3fhDl1ohdVspS1zHf5ouDf0WDnyn6RqJMvUntn05peYX-wTEn4Eu7DxiioeO0IFdVZ3sV8xk7IBX7sV8rk4EoqlM48JkdEejcuYLmHq0nkyjO90ZOF_GBgD5UHDGNaub-Olz42A6JB9Wb-BLw-okFv3EjsZCapeZCMHeh9KSg39IgrFtpL_YCrbBiubinrAX6hY9T',
  philosophy:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuCZxxcAPPcT3I4igUd8uuVMlyAWS1i-i9RLdVA9CVvCWLPVPMcugRJPkzHgl6Q3_klJZRj-mlv7EQqI05SmM41g0dFwvW1WgvB30GT2eBT2iz51FTFNRSo6M7w2wrr1-YZVXwYOUW-w-UUx5Ze_LP_ZnuCB-U03r7PZI4lqtPV5PFhdSq2_vbCDZ_UU8vGL5YI7twWpBNaoLVXsfoJbwCkCvtNMmRS8BFBrWMP9P-Og',
};

export const COLLECTIONS: RitualCollection[] = [
  {
    id: 'teas',
    title: 'Mind & Gut Herbal Teas',
    kicker: 'Internal Harmony',
    description:
      'Thoughtfully blended adaptogenic infusions, loose-leaf flowers, and digestive roots crafted for sacred daily tea ceremonies.',
    countLabel: 'View Tea Blends',
    filterCategory: 'Teas',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDEyH04s47TN2zy3Djpf-kqx_BWQHy9tJMLCKq2yVVLWPZqqi9jRpkn0tcg5Uv50-YOV1177jmzRYJQqlzTVIJnQ03PU7e-6-OJe90ZVCdrNYbWT-cGkG4YWHg7cob3N-6htw72j30sasOK0UXfAc17rCvmQtaBo5NGgKszQfjECMF0jXNUG7G1jNzLDmrOnZSRTH1-xS8ndAiuO__kkoI77L3UJC4qpDvgoyTAKNmU',
    imageAlt:
      'Artisanal loose-leaf herbal tea ingredients including whole chamomile blossoms, dried hibiscus calyces, green cardamom pods and Ceylon cinnamon sticks in a rustic ceramic speckled bowl on textured linen.',
  },
  {
    id: 'skincare',
    title: 'Face Oils & Ubtans',
    kicker: 'Skin Vitality',
    description:
      'Time-honored botanical skincare inspired by classical Ayurvedic recipes with wild Kashmiri saffron and pure sandalwood pastes.',
    countLabel: 'View Facial Rituals',
    filterCategory: 'Skincare',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDBQDZX2JbQ1ULS9m2BZSJwIYqhrHAeeTCbOxl1crUkhqKeyO1f-TfkJ1Jyf7H90CDbZ5gG_MSittSlsPN3Ys4oUpMlxvGn-L4gQ7eFyLtq8vCPXhG3uU6F4rS4tpBa-zV1Strz1an5VjefZyt60pQb8njW811YOcTHfkZ0oBk-yxKFEDsKVK3A-mHruEIwv2ougQIfLqpFUI1sfki2LWxyFbQ0EO3370fOAVxxlKEA',
    imageAlt:
      'Glowing amber glass bottle of Kumkumadi Tailam with dropper dripping golden herbal oil, surrounded by real red saffron strands and marigold petals on travertine stone.',
  },
  {
    id: 'hair-lip',
    title: 'Hair & Lip Care',
    kicker: 'Follicular & Barrier',
    description:
      'Handcrafted nourishing scalp elixirs steeped with Bhringraj, cold-pressed black sesame, and deeply soothing organic rosehip lip salves.',
    countLabel: 'View Barrier Elixirs',
    filterCategory: 'Hair & Lip',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAbezpqbR7G036oIsEWVm16w0qAcHKBCZDpGrlhdgOo9PaYqMC33Kzek5tWIWr0RFzoDgN7goVihjzROaFjisHUHW7hDB0pQYxaYT9AwE79Eat5RNzqcC5fYHFIeWZ_Ye8CtVGF1gT3XJ4kkJRrSVmzTdTmE_iPo1Pckk4yt2XgZmLNKYu63HyF10edxYOU-0xy8JgILrKkksjcSnPjFTiN_XWurFPzdt0gICdX4JXZ',
    imageAlt:
      'Artisanal glass bottles of botanical hair oils alongside fresh green leaves, Indian gooseberry amla, and botanical lip salve jar displayed on raw travertine slab.',
  },
];

export const CRAFTSMANSHIP_STEPS: CraftsmanshipStep[] = [
  {
    step: '01',
    title: 'Carefully Selected Ingredients',
    description:
      'Single-origin Kashmiri saffron (Mongra grade), mountain-harvested holy tulsi, and hand-pulverized Kasturi turmeric sourced directly from regenerative biodynamic farms.',
    tag: 'Ethical Foraging',
    iconName: 'sprout',
  },
  {
    step: '02',
    title: 'Traditional Preparation Methods',
    description:
      'Slow herbal decoction over low embers, stone mortar-and-pestle grinding, and three-week cold maceration in heavy brass vessels preserve volatile flavonoids.',
    tag: 'Zero Chemical Heat',
    iconName: 'flask',
  },
  {
    step: '03',
    title: 'Small-Batch Crafting',
    description:
      'Strictly limited to 40 individually hand-filled vessels per run. Hand-signed batch certificates guarantee the active bio-potency of each living preparation.',
    tag: 'Batch Cap 40 Units',
    iconName: 'hash',
  },
  {
    step: '04',
    title: 'Thoughtfully Packaged',
    description:
      'Encased in ultraviolet-filtering European amber apothecary glass, non-toxic soy-ink stone paper, and sealed with traditional bee-friendly botanical wax.',
    tag: 'Zero Plastic Waste',
    iconName: 'recycle',
  },
];

export const PRODUCTS: Product[] = [
  {
    id: 'kumkumadi-face-oil',
    name: 'Kumkumadi Face Oil',
    botanicalName: 'Crocus Sativus · 30ml',
    category: 'Skincare',
    badgeLabel: 'Batch No. 04 / 40',
    badgeTone: 'primary',
    shortVolume: '30ml',
    price: 68,
    rating: 4.9,
    reviewCount: 128,
    shortDescription:
      'Classical golden nectar slow-infused with 16 sacred Himalayan herbs, red saffron, and lotus blossom for luminous cellular clarity.',
    fullDescription:
      'Prepared in small brass urulis according to the Ashtanga Hridaya text, our Kumkumadi Tailam macerates Mongra Kashmiri saffron, red sandalwood, vetiver, and sacred lotus stamen in cold-pressed sesame and goat milk decoction for twenty-one lunar nights.',
    ritualUsage:
      'Warm 3 to 4 drops between clean palms after misting with floral hydrosol. Press gently across damp skin using upward strokes before sleep.',
    doshaAffinity: 'Tridoshic · Especially Pitta & Vata',
    keyBotanicals: ['Kashmiri Saffron', 'Mysore Sandalwood', 'Lotus Stamen', 'Manjistha Root'],
    batchNumber: 'Batch No. 04',
    unitsRemaining: 11,
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDZUwAfWRVn-AzItCuJWuRU3B1gMPXXPP6sT-vadK_YWBRS-bKX0mZYRDJJLctO93cdz5UQEkUM9wTMvbSfehdZgNjmIG4iuPpWuMCr4scEnPYYCVUTWJHtAy3sRmbkf606Ot5GKzgHqA2ZWj05rcs-YC8NnlMWjiMWH3ig9hzuig6LdqHcpLbe8KDlALmf9RGQE9hXjnVBKLuJ5UkOOOctimAiDRd4AuZMHSyNgIC1',
    imageAlt:
      'Kumkumadi Tailam amber dropper bottle on natural travertine stone surrounded by dried saffron threads and golden marigold petals.',
    variants: [
      { id: 'kumkumadi-30ml', label: '30ml Amber Dropper', volume: '30ml', price: 68 },
      { id: 'kumkumadi-50ml', label: '50ml Reserve Vessel', volume: '50ml', price: 98 },
    ],
  },
  {
    id: 'traditional-herbal-ubtan',
    name: 'Traditional Herbal Ubtan',
    botanicalName: 'Chandan & Turmeric',
    category: 'Skincare',
    badgeLabel: 'Pure Powder · 100g',
    badgeTone: 'secondary',
    shortVolume: '100g',
    price: 44,
    rating: 5.0,
    reviewCount: 94,
    shortDescription:
      'Coarsely crushed therapeutic grains, red sandalwood, vetiver root, and sun-cured kasturi manjal for non-stripping dermal renewal.',
    fullDescription:
      'Stone-milled in Wayanad from wild non-staining Kasturi turmeric, aged Mysore sandalwood heartwood, roasted chickpea flour, and Pushkar rose petals. Gently buffs away congestion while preserving the skin’s natural lipid veil.',
    ritualUsage:
      'Blend one spoonful of dry ubtan with raw milk, rosewater, or honey into a creamy paste. Massage gently in circular motions and rinse before it dries completely.',
    doshaAffinity: 'Kapha & Pitta Balancing',
    keyBotanicals: ['Wild Turmeric', 'Mysore Sandalwood', 'Damask Rose', 'Vetiver Root'],
    batchNumber: 'Batch No. 04',
    unitsRemaining: 16,
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBSZ2TMXCfjLi6Cd-MAuA8hweda33BAtSuJWZ0jYwdn8Ttk35Svb0kGYP6Ea_c0Fw0TL3imfxbJGA0FHpiitOzEi1n5MvV7fIM-VIH4nhqraYfi4MQ_SrxCsFwEMl8PZxK41e14-_gJWV7dH_OBKbhcArR_cz2c1yLT8Viu3RsBveDr-DYldUvW_Ghh9bITzrrqb7SZnn6BnT5Nu3eVUyRuWijz4AQCLFojlN8lmYnv',
    imageAlt:
      'Earthhitta herbal ubtan exfoliating powder in a stone jar beside a clay bowl of paste, fresh basil leaves, and turmeric roots.',
    variants: [
      { id: 'ubtan-100g', label: '100g Apothecary Jar', volume: '100g', price: 44 },
      { id: 'ubtan-200g', label: '200g Refill Pouch + Jar', volume: '200g', price: 76 },
    ],
  },
  {
    id: 'botanical-scalp-hair-oil',
    name: 'Botanical Scalp Hair Oil',
    botanicalName: 'Eclipta Alba',
    category: 'Hair & Lip',
    badgeLabel: 'Cold-Pressed · 100ml',
    badgeTone: 'primary',
    shortVolume: '100ml',
    price: 52,
    rating: 4.8,
    reviewCount: 81,
    shortDescription:
      'A restorative head massage oil steeped with false daisy (Bhringraj), Indian gooseberry (Amla), and black sesame for dense follicular resilience.',
    fullDescription:
      'Simmered over a gentle wood fire in iron vessels, cold-pressed black sesame oil absorbs the active alkaloids of wild Bhringraj, fresh forest Amla, Brahmi leaves, and hibiscus petals to nourish roots and calm mental fatigue.',
    ritualUsage:
      'Warm gently by placing the bottle in a cup of hot water. Part hair into sections, massage deeply into the scalp for ten minutes, and leave overnight before cleansing.',
    doshaAffinity: 'Vata & Pitta Grounding',
    keyBotanicals: ['Bhringraj Leaf', 'Wild Amla', 'Black Sesame', 'Brahmi'],
    batchNumber: 'Batch No. 04',
    unitsRemaining: 9,
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDqMX5pN1QQSCNhr0LZxaHfUaLVx-H_jvsCLAwh68M_k-lE6f91lFISKWrzKMlW455VSwKvlvJaETl3GmwUOCrxASaMgY8x33X22oGogoMs3K3JDMM9C4bpFMQAW20Odrc636g04PUhjeUNw8Te0PBdAC_aNp-IdKtED_9c-IaSmQIDsCRZjegDIdhouAAZnmf4vzlGXkq7tB93JpTDiv9P5fMY7lMGaKOwCbKNepO5',
    imageAlt:
      'Dark amber glass herbal tincture bottle with dropper resting on textured linen beside fresh leaves and wooden combs.',
    variants: [
      { id: 'hair-oil-100ml', label: '100ml Glass Flacon', volume: '100ml', price: 52 },
      { id: 'hair-oil-200ml', label: '200ml Ritual Bottle', volume: '200ml', price: 88 },
    ],
  },
  {
    id: 'mindful-herbal-tea',
    name: 'Mindful Herbal Tea',
    botanicalName: 'Ocimum Sanctum',
    category: 'Teas',
    badgeLabel: 'Whole Leaf · 75g',
    badgeTone: 'tertiary',
    shortVolume: '75g',
    price: 32,
    rating: 4.9,
    reviewCount: 165,
    shortDescription:
      'A grounding twilight elixir combining three varieties of mountain tulsi, German chamomile, and green cardamom pods for meditative decompression.',
    fullDescription:
      'Shade-dried in the Uttarakhand foothills to lock in volatile essential oils, this caffeine-free infusion pairs Rama, Krishna, and Vana tulsi with whole chamomile blossoms, Idukki green cardamom, and crushed licorice root.',
    ritualUsage:
      'Steep one generous teaspoon per 220ml of freshly boiled water (92°C) covered for 5 minutes. Inhale the warm vapor before sipping slowly at dusk.',
    doshaAffinity: 'Vata Pacifying · Evening Calm',
    keyBotanicals: ['Holy Tulsi', 'Chamomile Blossom', 'Green Cardamom', 'Licorice Root'],
    batchNumber: 'Batch No. 04',
    unitsRemaining: 19,
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuCKBBBRqn5JcmW1A4-4jJLkQIxs77OcAvXLkZirXF22m6NZ_GXnS4_XiFBVAFvJxL0Hyy0jaQL8ImaGuKP_g9UZm6jXGepuNc0sDRN14pluzWAIrL1AYWbQIeva2t5XSRgtx7gd-U9C6VL7h-eTfuGHg2nINaX4CHLwtQAO1M4ASfRNGBxlhmbZP7KplpU9YSCn67ylUM1E7sf1-x_Rg1EK3kW1gSx_X4P4Uha1FtkR',
    imageAlt:
      'Apothecary glass jar of loose herbal tea beside a brass strainer and steaming ceramic cup filled with golden herbal infusion.',
    variants: [
      { id: 'mindful-tea-75g', label: '75g Amber Apothecary Jar', volume: '75g', price: 32 },
      { id: 'mindful-tea-150g', label: '150g Twin Tin Set', volume: '150g', price: 56 },
    ],
  },
  {
    id: 'digestive-herbal-tea',
    name: 'Digestive Herbal Tea',
    botanicalName: 'Foeniculum Vulgare',
    category: 'Teas',
    badgeLabel: 'Whole Seed · 80g',
    badgeTone: 'secondary',
    shortVolume: '80g',
    price: 30,
    rating: 4.8,
    reviewCount: 72,
    shortDescription:
      'Post-prandial botanical soothing with sweet fennel, roasted carom seeds (ajwain), dried sun-cured ginger, and spearmint leaves.',
    fullDescription:
      'Inspired by classical Agni-kindling tisanes, whole heirloom fennel seeds are lightly dry-toasted in clay pans before blending with wild ajwain, sun-dried Malabar ginger rhizomes, and cooling garden spearmint.',
    ritualUsage:
      'Bruise one teaspoon of seeds lightly before steeping in hot water for 6 minutes. Sip warm twenty minutes after meals to support effortless assimilation.',
    doshaAffinity: 'Agni Kindling · All Doshas',
    keyBotanicals: ['Heirloom Fennel', 'Roasted Ajwain', 'Malabar Ginger', 'Spearmint'],
    batchNumber: 'Batch No. 04',
    unitsRemaining: 22,
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuA_85LerUBCnm5N8QLQqyniM0frTcWToGINfJC4FVTpAMvzw4cAFpCdjbhHM83G5VKlHCz5almPhAp_U-yNYIPaa2YngQfUCNS3xmDkBLju_S-is8DBnX40y5HhN2w1z0r57Ns3sboxJOAlm6IEdXdfVRlCw62m2j25NNA0_vOhsZ0zqBfTthuZKmX52qxnCKtiGGMQmiauPYSDgcouVEK4aUmBDBaYkYRsvKhwW_q8',
    imageAlt:
      'Ceramic bowl filled with toasted fennel seeds, ajwain, dried ginger pieces, and wild mint on handcrafted paper in warm sunlight.',
    variants: [
      { id: 'digestive-tea-80g', label: '80g Amber Apothecary Jar', volume: '80g', price: 30 },
      { id: 'digestive-tea-160g', label: '160g Pantry Reserve', volume: '160g', price: 52 },
    ],
  },
  {
    id: 'botanical-rosehip-lip-oil',
    name: 'Botanical Rosehip Lip Oil',
    botanicalName: 'Rosa Damascena',
    category: 'Hair & Lip',
    badgeLabel: 'Cold Infusion · 12ml',
    badgeTone: 'tertiary',
    shortVolume: '12ml',
    price: 26,
    rating: 4.9,
    reviewCount: 110,
    shortDescription:
      'A silken glossing balm formulated with unrefined rosehip oil, grass-fed golden cultured ghee, and steam-distilled damask rose essence.',
    fullDescription:
      'In Ayurvedic tradition, shata-dhauta-ghrita (hundred-times washed ghee) restores parched mucosal barriers. We blend cultured A2 ghee with cold-pressed Andean rosehip seed oil and Pushkar damask rose otto.',
    ritualUsage:
      'Glide over lips morning and night, or press lightly onto cheekbones for a dewy botanical sheen free of synthetic waxes or petroleum.',
    doshaAffinity: 'Vata & Pitta Soothing',
    keyBotanicals: ['Damask Rose', 'Rosehip Seed', 'Cultured A2 Ghee', 'Kokum Butter'],
    batchNumber: 'Batch No. 04',
    unitsRemaining: 14,
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuCHyECW91g00tuyIFvNS1j1dCh5SUhtnT1CxezALZhdEPmKJoMO-ut9ebSDs3GNhLFGU5oPAAzHZ0k6WdNxlrlU_3XuFxWIZHHCiOff-tS3GJxMm8MshWfUG06c_XVFHEoDSQYR5nR5KVi4dX5ccNWV-FjOg8_muH89SJHSQOytqkuICQMePvGP2BNl6jPPbIUK2nVilKah5bh_2wnmbDw7ELiQBcMzl5hKDtBHymNS',
    imageAlt:
      'Small glass lip elixir roller bottle with golden cap resting next to dried damask rose petals on warm sandstone tile.',
    variants: [
      { id: 'lip-oil-12ml', label: '12ml Glass Roller', volume: '12ml', price: 26 },
      { id: 'lip-oil-duo', label: '2 × 12ml Ritual Duo', volume: '24ml', price: 46 },
    ],
  },
];

export const BOTANICALS: BotanicalMonograph[] = [
  {
    id: 'saffron',
    name: 'Saffron',
    latinName: 'Crocus sativus',
    origin: 'Kashmir Valley',
    summary:
      'Hand-plucked at dawn. Concentrated in crocin and safranal for rapid hyperpigmentation alleviation and radiant cell regeneration.',
    harvestWindow: 'Late October — Early November, pre-sunrise harvest',
    extractionMethod: '21-day cold lipid maceration in brass vessels',
    phytonutrients: 'Crocin, Picrocrocin, Safranal, Carotenoid antioxidants',
    ayurvedicAction: 'Varnya (complexion-illuminating) and Tridosha harmonizer',
    relatedProductIds: ['kumkumadi-face-oil'],
    iconName: 'flower',
  },
  {
    id: 'sandalwood',
    name: 'Sandalwood',
    latinName: 'Santalum album',
    origin: 'Mysore Highlands',
    summary:
      'Aged heartwood ground into cooling micro-powders. Renowned for Pitta pacification, sebum balance, and meditative skin composure.',
    harvestWindow: 'Ethical fallen-heartwood collection, aged 18+ years',
    extractionMethod: 'Granite stone wet-milling & low-temperature steam hydro-distillation',
    phytonutrients: 'Alpha-santalol, Beta-santalol',
    ayurvedicAction: 'Sheeta Virya (deeply cooling) and calming to reactive tissue',
    relatedProductIds: ['traditional-herbal-ubtan', 'kumkumadi-face-oil'],
    iconName: 'trees',
  },
  {
    id: 'holy-tulsi',
    name: 'Holy Tulsi',
    latinName: 'Ocimum tenuiflorum',
    origin: 'Uttarakhand Foothills',
    summary:
      'The revered "Queen of Herbs". An adaptogenic botanical shield neutralizing environmental oxidative stress and regulating cortisol response.',
    harvestWindow: 'Pre-flowering morning cut, shade-cured on bamboo racks',
    extractionMethod: 'Whole-leaf air dehydration & warm aqueous infusion',
    phytonutrients: 'Eugenol, Ursolic acid, Rosmarinic acid',
    ayurvedicAction: 'Rasayana (rejuvenative adaptogen) & Prana clarifier',
    relatedProductIds: ['mindful-herbal-tea'],
    iconName: 'leaf',
  },
  {
    id: 'damask-rose',
    name: 'Damask Rose',
    latinName: 'Rosa damascena',
    origin: 'Pushkar Gardens',
    summary:
      'Steam hydro-distilled in traditional deg-bhapka copper alembics to preserve all aromatic water-soluble micro-nutrients.',
    harvestWindow: 'March — April dawn blossom pick while dew remains',
    extractionMethod: 'Traditional copper deg-bhapka slow hydro-distillation',
    phytonutrients: 'Citronellol, Geraniol, Polyphenolic flavonoids',
    ayurvedicAction: 'Hridya (heart-soothing) and mucosal hydration booster',
    relatedProductIds: ['botanical-rosehip-lip-oil', 'traditional-herbal-ubtan'],
    iconName: 'sparkles',
  },
  {
    id: 'wild-turmeric',
    name: 'Wild Turmeric',
    latinName: 'Curcuma aromatica',
    origin: 'Wayanad Forest',
    summary:
      'Non-staining wild jungle rhizome, sun-dried on coir mats and stone-ground to provide natural anti-inflammatory illumination.',
    harvestWindow: 'Winter solstice rhizome digging after foliage die-back',
    extractionMethod: 'Sun-curing on woven coir mats & slow cold burr grinding',
    phytonutrients: 'Curcuminoids, Turmerone, Borneol',
    ayurvedicAction: 'Krimighna (purifying) and luminous skin tonifier',
    relatedProductIds: ['traditional-herbal-ubtan'],
    iconName: 'wheat',
  },
];

export const TESTIMONIALS: Testimonial[] = [
  {
    id: 'devika',
    quote:
      'The Kumkumadi Face Oil completely restructured my evening routine. My skin drinks it up without the suffocating silicone slip of department store serums. It smells earthy, rich, and truly alive.',
    author: 'Devika Sharma',
    location: 'Verified Ritualist · Bangalore',
    productLabel: 'Kumkumadi',
    productId: 'kumkumadi-face-oil',
  },
  {
    id: 'marcus',
    quote:
      'The Mindful Herbal Tea has substituted my late-night wine habit. The aroma of holy tulsi combined with whole cardamom pods settles my nervous system within minutes. You can taste the hand-harvesting.',
    author: 'Marcus Vance',
    location: 'Verified Ritualist · London',
    productLabel: 'Tulsi Tea',
    productId: 'mindful-herbal-tea',
  },
  {
    id: 'priya',
    quote:
      'Using the Traditional Herbal Ubtan feels like an ancient temple bathing ritual. It sloughs away dullness leaving a soft golden halo on the skin without stinging or stripping natural oils.',
    author: 'Priya Nair',
    location: 'Verified Ritualist · San Francisco',
    productLabel: 'Ubtan Mask',
    productId: 'traditional-herbal-ubtan',
  },
];

export const JOURNAL_ARTICLES: JournalArticle[] = [
  {
    id: 'slow-evening-tea',
    category: 'Tea Rituals',
    readTime: '5 Min Read',
    title: 'The Art of Slow Evening Tea: Calming Vata at Dusk',
    excerpt:
      'How the simple sensory deliberate act of steeping loose holy tulsi and crushed cardamom creates an energetic barrier against modern hyper-connectivity.',
    author: 'Ananya Varma',
    publishedDate: 'Autumn Dispatch · Vol. IV',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAH4Lf-W099msbQATOepjb2uQvbkA7UPxxbIxoh1pmlAsuUn62WBVFU5qEFoXSNwoG-m6JNFNLzqIAnEu3l8vIG69cj4iixf3PSirLUhtBwdL2MyM1jAVbyp0OotVkMyahcHHMvFbHKkwSoBn87NSvePuE7aDebZstyT9v3VcoHbLu9pa8CewEGS99nBZeBNJkyGyWcybUXtM9MyUJwG5PQ5LaLGa-ugJ4jmspTya79',
    imageAlt:
      'Ceramic teacup filled with steaming amber tea next to open book, fresh sage sprigs, and dried chamomile flowers in afternoon window light.',
    paragraphs: [
      'In Ayurvedic chronobiology, the hours between two and six in the afternoon belong to Vata—governed by air and ether. When screens, deadlines, and fluorescent rooms extend that restless wind well past sunset, the nervous system loses its natural landing gear.',
      'Steeping whole-leaf herbs rather than bleached paper tea bags restores friction and ceremony to the transition from work to rest. Watching mountain-grown Rama and Krishna tulsi unfurl in warm porcelain invites the breath to lengthen before the first sip is even taken.',
      'Pair the infusion with freshly bruised Idukki cardamom pods and dim overhead lighting. Keep the cup covered during its five-minute steep so delicate monoterpenes condense back into the liquor rather than escaping into the air.',
    ],
    featuredProductId: 'mindful-herbal-tea',
  },
  {
    id: 'micro-batches-active-botanicals',
    category: 'Formulation Science',
    readTime: '7 Min Read',
    title: 'Why Micro-Batches Matter for Active Botanicals',
    excerpt:
      'Industrial cosmetics degrade bio-actives with ultra-high temperatures. Discover why slow cold infusions in amber glass hold the living force of herbs.',
    author: 'Dr. Kavita Menon',
    publishedDate: 'Apothecary Notes · Vol. IV',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDFD7P3bW_sE1g38jnxKHJR8DcwF_oJXeaNVfgyqsZDeweDBiHxupgxpxk45qYyvMJx1u8XWOsDjvNYwFbFD7fNx_HNJqdF0evZl0XjjsQh9tZaOI1uJrmvevLE5RlphIBtlnrsn0YyeNi9kLeUX-ZQnZW4KJf2blNMwDTR8PZCcU3WMemUvEZV_oDAsCOm9c52c9VpmyO4phOY0PyDSKWYDjhc1RTqUvTGzJfikWq6',
    imageAlt:
      'Artisanal glass bottles with hand-written labels arranged on a wooden apothecary shelf with dried flowers in ceramic vases.',
    paragraphs: [
      'Conventional beauty supply chains are engineered around three-year warehouse stability. To survive shipping containers and bright retail shelves, whole plant infusions are routinely flash-heated, bleached, or replaced with isolated synthetic fractions.',
      'By capping every Earthhitta extraction at forty numbered vessels, we eliminate warehousing altogether. Harvested botanicals move from grower to copper or brass maceration vessel within weeks of curing, preserving fragile carotenoids, crocin, and volatile plant esters.',
      'Each bottle is poured into European ultraviolet-filtering amber glass and sealed with botanical wax so light cannot oxidize cold-pressed sesame, rosehip, or sandalwood lipids before they reach your vanity.',
    ],
    featuredProductId: 'kumkumadi-face-oil',
  },
  {
    id: 'abhyanga-self-oil-massage',
    category: 'Daily Dinacharya',
    readTime: '6 Min Read',
    title: 'Abhyanga: The Ancient Practice of Warm Self-Oil Massage',
    excerpt:
      'A somatic step-by-step guide to pacifying the nervous system, draining the lymphatic system, and feeding the skin with warm botanical sesame oil.',
    author: 'Raghavendra Rao',
    publishedDate: 'Dinacharya Series · Vol. III',
    imageUrl:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBkEZD50Bzt08rDGlE-NcESRfXBDzWfLhLykuaWXXRuolbqsTjuON8EvYZHPPNOM6SWG5LWrZnwLU6YplNFOUyVwpxnfvvO129yABbHWdfVv3ax9Y3VXswMaiBeqO3aI-qAB3NzMWdPmvbU1IK_Cn8I02g32oR7K_HA6aC7WuVYAOWe-NR0wz58Qr5v7TROERGfUixig5NFQdK1m8WWPL7uuvtTGkMe1PmDKDcsGohw',
    imageAlt:
      'Warm golden massage oil in a handcrafted bronze kansa bowl surrounded by marigold flowers and raw sesame seeds.',
    paragraphs: [
      'In Sanskrit, the word sneha means both "oil" and "love." Classical Ayurvedic physicians prescribed daily Abhyanga—self-massage with warm herbalized oil—not merely for supple skin, but to anchor sensory awareness inside the body.',
      'Begin at the crown of the head with Bhringraj-infused sesame oil, using slow circular pressure across the scalp before sweeping long strokes down the limbs and clockwise circles across the abdomen and joints.',
      'Allow fifteen quiet minutes for the lipid infusion to penetrate before stepping into a warm bath or rinsing with herbal ubtan paste. The result is deep lymphatic ease and restorative sleep.',
    ],
    featuredProductId: 'botanical-scalp-hair-oil',
  },
];

export const POLICY_DOCS: Record<PolicyDoc['id'], PolicyDoc> = {
  shipping: {
    id: 'shipping',
    title: 'Shipping & Returns',
    subtitle: 'Careful dispatch from our Kerala & Himalayan apothecaries.',
    sections: [
      {
        heading: 'Small-Batch Dispatch Cadence',
        body: 'Orders placed before 2:00 PM IST are hand-packed in plastic-free honeycomb paper and dispatched within 24 hours. Complimentary herbal ritual samples accompany every order above $75.',
      },
      {
        heading: 'Transit Windows',
        body: 'Domestic deliveries arrive within 3–5 business days. International express courier orders arrive in 5–8 business days with full carbon-offset tracking.',
      },
      {
        heading: 'Apothecary Guarantee',
        body: 'Unopened amber glass vessels may be returned within 30 days of delivery. If a vessel arrives compromised during transit, send a photograph to concierge@earthhitta.com for an immediate complimentary replacement.',
      },
    ],
  },
  faq: {
    id: 'faq',
    title: 'Concierge FAQs',
    subtitle: 'Guidance on formulation potency, storage, and Ayurvedic pairing.',
    sections: [
      {
        heading: 'How long do small-batch oils stay potent?',
        body: 'Because we omit synthetic preservatives and flash-pasteurization, our oil infusions are freshest within 12 months of opening when stored away from direct midday sunlight.',
      },
      {
        heading: 'Are your formulations tested for heavy metals and purity?',
        body: 'Every 40-unit micro-batch undergoes third-party GC-MS botanical verification and heavy-metal screening prior to wax sealing.',
      },
      {
        heading: 'Can I pair Kumkumadi Face Oil with the Herbal Ubtan?',
        body: 'Yes. Cleanse and gently polish skin in the evening using Traditional Herbal Ubtan blended with rosewater, then press 3 drops of Kumkumadi Face Oil onto damp skin.',
      },
    ],
  },
  privacy: {
    id: 'privacy',
    title: 'Privacy Policy',
    subtitle: 'Quiet stewardship of your personal correspondence.',
    sections: [
      {
        heading: 'Zero Data Brokerage',
        body: 'EARTHHITTA never sells, rents, or trades patron email addresses, ritual preferences, or delivery details with third-party advertisers.',
      },
      {
        heading: 'Local & Order Records',
        body: 'Your shopping bag, saved ritual wishlist, and order confirmation history remain private and encrypted, used solely to fulfill deliveries and share requested lunar harvest dispatches.',
      },
    ],
  },
  terms: {
    id: 'terms',
    title: 'Terms of Ritual',
    subtitle: 'Standards of botanical craftsmanship and mindful use.',
    sections: [
      {
        heading: 'Natural Botanical Variation',
        body: 'Because we work exclusively with single-origin whole harvests rather than synthetic dyes or fragrances, subtle shifts in amber hue or aroma reflect seasonal rainfall and terroir.',
      },
      {
        heading: 'Patch Testing Guidance',
        body: 'Active botanical concentrates carry rich natural terpenes. We always recommend testing a drop of oil or ubtan paste on the inner forearm 24 hours prior to full facial application.',
      },
    ],
  },
  contact: {
    id: 'contact',
    title: 'Apothecary Concierge',
    subtitle: 'Speak directly with our herbalists in Kerala & Uttarakhand.',
    sections: [
      {
        heading: 'Private Formulation Consultations',
        body: 'Reach our dispensary herbalists Monday through Saturday, 9:00 AM – 6:00 PM IST at concierge@earthhitta.com for personalized dosha pairing.',
      },
      {
        heading: 'Apothecary Studio',
        body: 'Fort Kochi Botanical Blending House, Kerala 682001 · Sourcing Collective across Wayanad, Mysore, Pushkar, Kashmir, and Uttarakhand.',
      },
    ],
  },
};
