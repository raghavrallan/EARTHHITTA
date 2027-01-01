import { z } from "zod";

export const emailSchema = z.email().trim().toLowerCase();

export const passwordSchema = z.string().min(8, "Use at least 8 characters.").max(72);

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "The new passwords do not match.",
  })
  .refine((value) => value.password !== value.currentPassword, {
    message: "Choose a password that is different from the current one.",
  });

/** Recovery reset: same password min/max as signup, plus matching confirm. */
export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "The new passwords do not match.",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name.").max(80),
  email: emailSchema,
  password: passwordSchema,
});

export const addressSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the name for delivery."),
  line1: z.string().trim().min(3, "Enter the street address."),
  city: z.string().trim().min(2, "Enter the city."),
  region: z.string().trim().min(2, "Enter the region."),
  postalCode: z.string().trim().min(3, "Enter the postal code.").max(16),
  country: z.string().trim().min(2, "Enter the country."),
  phone: z
    .string()
    .trim()
    .max(40, "That phone number is too long.")
    .refine((value) => value.replace(/\D/g, "").length >= 10, "Enter a phone number with at least 10 digits."),
});

/** Digits-only length after stripping non-digits (checkout / Shiprocket / customer_addresses). */
export function customerAddressPhoneDigits(phone: string): number {
  return phone.replace(/\D/g, "").length;
}

/** True when the phone has at least 10 digits after stripping non-digits. */
export function isValidCustomerAddressPhone(phone: string): boolean {
  return customerAddressPhoneDigits(phone) >= 10;
}

const customerAddressLabelSchema = z
  .string()
  .trim()
  .min(1, "Enter a label.")
  .max(40, "Keep the label under 40 characters.");

/** Create a saved customer address (Phase 3C.1). */
export const customerAddressCreateSchema = addressSchema.extend({
  label: customerAddressLabelSchema.default("Home"),
  isDefault: z.boolean().optional().default(false),
});

/** Update a saved customer address. */
export const customerAddressUpdateSchema = customerAddressCreateSchema.extend({
  addressId: z.uuid(),
});

/** Delete a saved customer address. */
export const customerAddressDeleteSchema = z.object({
  addressId: z.uuid(),
});

/** Set a saved customer address as the default. */
export const customerAddressSetDefaultSchema = z.object({
  addressId: z.uuid(),
});

/** Toggle a saved wishlist product (Phase 3C.3). */
export const wishlistToggleSchema = z.object({
  productId: z.uuid(),
});

/** Parse create form fields from FormData-like values. */
export function parseCustomerAddressCreateInput(input: {
  label?: unknown;
  fullName?: unknown;
  line1?: unknown;
  city?: unknown;
  region?: unknown;
  postalCode?: unknown;
  country?: unknown;
  phone?: unknown;
  isDefault?: unknown;
}) {
  return customerAddressCreateSchema.safeParse({
    label: input.label ?? "Home",
    fullName: input.fullName,
    line1: input.line1,
    city: input.city,
    region: input.region,
    postalCode: input.postalCode,
    country: input.country ?? "India",
    phone: input.phone,
    isDefault: input.isDefault === true || input.isDefault === "on" || input.isDefault === "true",
  });
}

/** Parse update form fields from FormData-like values. */
export function parseCustomerAddressUpdateInput(input: {
  addressId?: unknown;
  label?: unknown;
  fullName?: unknown;
  line1?: unknown;
  city?: unknown;
  region?: unknown;
  postalCode?: unknown;
  country?: unknown;
  phone?: unknown;
  isDefault?: unknown;
}) {
  return customerAddressUpdateSchema.safeParse({
    addressId: input.addressId,
    label: input.label ?? "Home",
    fullName: input.fullName,
    line1: input.line1,
    city: input.city,
    region: input.region,
    postalCode: input.postalCode,
    country: input.country ?? "India",
    phone: input.phone,
    isDefault: input.isDefault === true || input.isDefault === "on" || input.isDefault === "true",
  });
}

export const reviewSchema = z.object({
  productId: z.uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  body: z.string().trim().min(20, "Write at least 20 characters.").max(1200),
  location: z.string().trim().max(80).optional().default(""),
});

export const reviewDeleteSchema = z.object({
  reviewId: z.uuid(),
});

export function reviewAllowed(bought: boolean, alreadyReviewed: boolean): boolean {
  return bought && !alreadyReviewed;
}

export const quantitySchema = z.object({
  productId: z.uuid(),
  quantity: z.coerce.number().int().min(1).max(10),
});

export const adminOrderIdSchema = z.object({
  orderId: z.uuid(),
});

/** Admin confirm return & restore stock on a post-ship order. */
export const markOrderReturnedFormSchema = z.object({
  orderId: z.uuid(),
});

/** Manual refund note on the admin order desk. Amount is rupees text; convert with rupeesToPaise. */
export const orderRefundNoteFormSchema = z.object({
  orderId: z.uuid(),
  amount: z.string().trim().min(1, "Enter a refund amount in rupees."),
  note: z
    .string()
    .trim()
    .min(1, "Enter a refund note.")
    .max(2000, "Keep the refund note under 2000 characters."),
});

/** Customer return-request intake (Phase 3C.4). Reason trimmed 1..1000. */
export const submitReturnRequestSchema = z.object({
  orderId: z.uuid(),
  reason: z
    .string()
    .trim()
    .min(1, "Enter a reason for the return.")
    .max(1000, "Keep the reason under 1000 characters."),
});

/** Admin approve / reject / complete a return request. Optional note ≤1000. */
export const adminReturnRequestActionSchema = z.object({
  requestId: z.uuid(),
  adminNote: z
    .string()
    .trim()
    .max(1000, "Keep the admin note under 1000 characters.")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});

/** Desk phone: blank keeps the stored value; otherwise same rule as checkout. */
export const optionalDeskPhoneSchema = z
  .string()
  .trim()
  .max(40, "That phone number is too long.")
  .refine(
    (value) => value === "" || value.replace(/\D/g, "").length >= 10,
    "Enter a phone number with at least 10 digits.",
  );

export const queueShipmentSchema = z.object({
  orderId: z.uuid(),
  phone: optionalDeskPhoneSchema.optional().default(""),
});

export function nextLineQuantity(current: number, add: number): number | null {
  const next = current + add;
  if (next < 1 || next > 10) {
    return null;
  }
  return next;
}

export function validWeightGrams(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 20000;
}

const slugSchema = z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use a lowercase slug.");

/** Empty desk fields become null so public pages can omit the line. */
function optionalCopy(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value.length === 0 ? null : value))
    .refine((value) => value === null || value.length >= 2, {
      message: `Use at least 2 characters, or leave blank.`,
    });
}

export function getAllowedImageHosts(): string[] {
  const hosts = ["lh3.googleusercontent.com"];
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (supabaseUrl) {
    try {
      const parsed = new URL(supabaseUrl);
      hosts.push(parsed.hostname);
    } catch {
      // Invalid URL, skip
    }
  }
  return hosts;
}

export function validateImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    return getAllowedImageHosts().includes(parsed.hostname);
  } catch {
    return false;
  }
}

export const productImageUrlSchema = z.string().trim().url().refine(validateImageUrl, {
  message: "Image must be https and from an allowed host (Google or this project's storage).",
});

export const productFormSchema = z.object({
  id: z.uuid().optional(),
  collectionId: z.uuid(),
  slug: slugSchema,
  name: z.string().trim().min(2).max(120),
  ritual: z.enum(["skincare", "teas"]),
  latin: z.string().trim().min(2).max(80),
  badge: z.string().trim().min(2).max(40),
  badgeTone: z.enum(["primary", "secondary", "tertiary"]),
  price: z.string().trim(),
  stock: z.coerce.number().int().min(0).max(10000),
  summary: z.string().trim().min(10).max(400),
  description: z.string().trim().min(10).max(2000),
  imageUrl: productImageUrlSchema,
  imageAlt: z.string().trim().min(3).max(200),
  published: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(999),
  weightGrams: z.coerce.number().int().min(1).max(20000),
});

export const productImageFormSchema = z.object({
  id: z.uuid().optional(),
  productId: z.uuid(),
  url: productImageUrlSchema,
  alt: z.string().trim().min(3).max(200),
  sortOrder: z.coerce.number().int().min(0).max(999),
});

export const productVariantFormSchema = z.object({
  id: z.uuid().optional(),
  productId: z.uuid(),
  label: z.string().trim().min(1).max(80),
  priceCents: z.coerce.number().int().min(1).max(10_000_000),
  sku: z.string().trim().min(1).max(40),
  sortOrder: z.coerce.number().int().min(0).max(999),
  active: z.boolean(),
});

export const productRitualStepsSchema = z.object({
  title: z.string().trim().min(1).max(120),
  intro: z.string().trim().max(800).default(""),
  steps: z
    .array(
      z.object({
        number: z.string().trim().min(1).max(8),
        title: z.string().trim().min(1).max(120),
        body: z.string().trim().min(1).max(800),
      }),
    )
    .max(12),
});

export const productResultsPanelSchema = z.object({
  eyebrow: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(120),
  intro: z.string().trim().max(800).default(""),
  attribution: z.string().trim().max(160).default(""),
  stats: z
    .array(
      z.object({
        value: z.string().trim().min(1).max(16),
        body: z.string().trim().min(1).max(400),
      }),
    )
    .max(12),
});

/** Parse nullable jsonb from products; empty or invalid values become null. */
export function parseRitualSteps(value: unknown) {
  if (value == null) {
    return null;
  }
  const parsed = productRitualStepsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseResultsPanel(value: unknown) {
  if (value == null) {
    return null;
  }
  const parsed = productResultsPanelSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export const journalFormSchema = z.object({
  id: z.uuid().optional(),
  slug: slugSchema,
  category: z.string().trim().min(2).max(40),
  title: z.string().trim().min(2).max(160),
  author: optionalCopy(120),
  excerpt: z.string().trim().min(10).max(300),
  body: z.string().trim().min(20).max(8000),
  readMinutes: z.coerce.number().int().min(1).max(60),
  imageUrl: z.string().trim().url().refine(validateImageUrl, {
    message: "Image must be https and from an allowed host (Google or this project's storage).",
  }),
  imageAlt: z.string().trim().min(3).max(200),
  published: z.boolean(),
});

export const collectionFormSchema = z.object({
  id: z.uuid(),
  slug: slugSchema,
  name: z.string().trim().min(2).max(120),
  headline: optionalCopy(160),
  eyebrow: z.string().trim().min(2).max(80),
  description: z.string().trim().min(10).max(800),
  imageUrl: z.string().trim().url().refine(validateImageUrl, {
    message: "Image must be https and from an allowed host (Google or this project's storage).",
  }),
  imageAlt: z.string().trim().min(3).max(200),
  sortOrder: z.coerce.number().int().min(0).max(999),
});

export const seoFormSchema = z.object({
  path: z.string().trim().startsWith("/").max(120),
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(200),
});

/** Optional sanctuary/footer/newsletter copy — omitted keys stay valid for existing callers. */
const settingsCopyShort = z.string().trim().min(1).max(120);
const settingsCopyMedium = z.string().trim().min(1).max(200);
const settingsCopyLong = z.string().trim().min(1).max(2000);

export const settingsFormSchema = z.object({
  announcement: z.string().trim().min(1).max(2000),
  freeShipping: z.string().trim(),
  shipping: z.string().trim(),
  minimumOrder: z.string().trim(),
  taxRateBps: z.coerce.number().int().min(0).max(10000),
  lowStockThreshold: z.coerce.number().int().min(0).max(100000),
  sanctuaryEyebrow: settingsCopyShort.optional(),
  sanctuaryTitle: settingsCopyMedium.optional(),
  sanctuaryBody: settingsCopyLong.optional(),
  sanctuaryNote: settingsCopyLong.optional(),
  footerBlurb: settingsCopyLong.optional(),
  footerOriginLabel: settingsCopyShort.optional(),
  footerOrigin: settingsCopyMedium.optional(),
  newsletterTitle: settingsCopyMedium.optional(),
  newsletterBody: settingsCopyLong.optional(),
});

export function settingsWrite(input: {
  announcement: string;
  freeShippingCents: number;
  shippingCents: number;
  minimumOrderCents: number;
  taxRateBps: number;
  lowStockThreshold: number;
  sanctuaryEyebrow?: string;
  sanctuaryTitle?: string;
  sanctuaryBody?: string;
  sanctuaryNote?: string;
  footerBlurb?: string;
  footerOriginLabel?: string;
  footerOrigin?: string;
  newsletterTitle?: string;
  newsletterBody?: string;
}) {
  return {
    announcement: input.announcement,
    free_shipping_threshold_cents: input.freeShippingCents,
    shipping_cents: input.shippingCents,
    minimum_order_cents: input.minimumOrderCents,
    tax_rate_bps: input.taxRateBps,
    low_stock_threshold: input.lowStockThreshold,
    ...(input.sanctuaryEyebrow !== undefined ? { sanctuary_eyebrow: input.sanctuaryEyebrow } : {}),
    ...(input.sanctuaryTitle !== undefined ? { sanctuary_title: input.sanctuaryTitle } : {}),
    ...(input.sanctuaryBody !== undefined ? { sanctuary_body: input.sanctuaryBody } : {}),
    ...(input.sanctuaryNote !== undefined ? { sanctuary_note: input.sanctuaryNote } : {}),
    ...(input.footerBlurb !== undefined ? { footer_blurb: input.footerBlurb } : {}),
    ...(input.footerOriginLabel !== undefined ? { footer_origin_label: input.footerOriginLabel } : {}),
    ...(input.footerOrigin !== undefined ? { footer_origin: input.footerOrigin } : {}),
    ...(input.newsletterTitle !== undefined ? { newsletter_title: input.newsletterTitle } : {}),
    ...(input.newsletterBody !== undefined ? { newsletter_body: input.newsletterBody } : {}),
  };
}
