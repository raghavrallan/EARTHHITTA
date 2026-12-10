export type Ritual = "skincare" | "teas";

export type BadgeTone = "primary" | "secondary" | "tertiary";

export interface Product {
  id: string;
  slug: string;
  name: string;
  priceCents: number;
  ritual: Ritual;
  latin: string;
  badge: string;
  badgeTone: BadgeTone;
  rating: number | null;
  reviewCount: number;
  summary: string;
  image: string;
  imageAlt: string;
  stock: number;
  collectionId?: string;
}

export interface CollectionTile {
  eyebrow: string;
  title: string;
  description: string;
  cta: string;
  href: string;
  image: string;
  imageAlt: string;
}

export interface CraftStep {
  number: string;
  title: string;
  body: string;
  icon: string;
  label: string;
}

export interface Botanical {
  origin: string;
  name: string;
  latin: string;
  body: string;
  icon: string;
}

export interface Testimonial {
  quote: string;
  name: string;
  place: string;
  product: string;
  rating: number;
}

export interface JournalEntry {
  slug: string;
  category: string;
  title: string;
  author: string | null;
  excerpt: string;
  readTime: string;
  image: string;
  imageAlt: string;
}

export interface NavLink {
  label: string;
  href: string;
  tone: "display" | "quiet";
}

export interface HomeContent {
  announcement: string;
  navigation: NavLink[];
  hero: {
    provenance: string;
    homegrown: string;
    title: string;
    titleAccent: string;
    lede: string;
    primaryCta: string;
    secondaryCta: string;
    notes: { icon: string; label: string; hideOnSmall?: boolean }[];
    badgeTitle: string;
    badgeBody: string;
    image: string;
    imageAlt: string;
  };
  philosophy: {
    eyebrow: string;
    title: string;
    titleAccent: string;
    body: string;
    quote: string;
    founder: string;
    role: string;
    stat: string;
    statLabel: string;
    image: string;
    imageAlt: string;
  };
  collections: {
    eyebrow: string;
    title: string;
    intro: string;
    items: CollectionTile[];
  };
  craft: {
    eyebrow: string;
    title: string;
    intro: string;
    steps: CraftStep[];
  };
  dispensary: {
    eyebrow: string;
    title: string;
    products: Product[];
  };
  botanicals: {
    eyebrow: string;
    title: string;
    intro: string;
    items: Botanical[];
  };
  reflections: {
    eyebrow: string;
    title: string;
    items: Testimonial[];
  };
  journal: {
    eyebrow: string;
    title: string;
    items: JournalEntry[];
  };
  sanctuary: {
    eyebrow: string;
    title: string;
    body: string;
    note: string;
  };
  footer: {
    blurb: string;
    originLabel: string;
    origin: string;
    columns: { title: string; links: { label: string; href: string }[] }[];
    newsletterTitle: string;
    newsletterBody: string;
  };
}

export interface CartLine {
  productId: string;
  quantity: number;
}

export interface SubscribeState {
  status: "idle" | "success" | "error";
  message: string;
}

export interface CheckoutPayment {
  orderId: string;
  keyId: string;
  amount: number;
  currency: "INR";
  razorpayOrderId: string;
  name: string;
  email: string;
  contact: string;
}

export interface CheckoutState {
  status: "idle" | "error" | "pay";
  message: string;
  orderId?: string;
  payment?: CheckoutPayment;
}
