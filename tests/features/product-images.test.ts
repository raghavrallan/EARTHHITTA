// feature: product-images
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PRODUCT_IMAGES_BUCKET,
  PRODUCT_IMAGE_MAX_BYTES,
  PRODUCT_IMAGE_MIME_TYPES,
  catalogImageFolder,
  catalogImageObjectPath,
  isProductImageMime,
  parseCatalogImageUploadMeta,
  publicObjectUrl,
  uploadImageRejection,
} from "../../lib/storage/product-images.ts";
import { journalFormSchema, productFormSchema, validateImageUrl } from "../../lib/validation.ts";

const product = {
  collectionId: "11111111-1111-4111-8111-111111111111",
  slug: "mindful-herbal-tea",
  name: "Mindful Herbal Tea",
  ritual: "teas",
  latin: "Camellia sinensis",
  badge: "Daily",
  badgeTone: "primary",
  price: "32.00",
  stock: 40,
  summary: "A calm evening cup.",
  description: "Leaves for a short steep after supper.",
  imageUrl: "https://lh3.googleusercontent.com/tea.jpg",
  imageAlt: "Tin of tea",
  published: true,
  sortOrder: 1,
  weightGrams: 250,
};

const essay = {
  slug: "evening-tea",
  category: "Ritual",
  title: "Evening tea",
  author: "",
  excerpt: "A short note on steeping.",
  body: "Leaves for a short steep after supper.",
  readMinutes: 4,
  imageUrl: "https://lh3.googleusercontent.com/tea.jpg",
  imageAlt: "Tin of tea",
  published: false,
};

const mimeRejection = "Use a JPEG, PNG, WebP, or AVIF image.";

test("validateImageUrl accepts https Google and rejects http or foreign hosts", () => {
  assert.equal(validateImageUrl("https://lh3.googleusercontent.com/tea.jpg"), true);
  assert.equal(validateImageUrl("http://lh3.googleusercontent.com/tea.jpg"), false);
  assert.equal(validateImageUrl("https://evil.example/tea.jpg"), false);
});

test("validateImageUrl accepts https product-images URLs when NEXT_PUBLIC_SUPABASE_URL is set", () => {
  const previous = process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
  try {
    const url = `https://project.supabase.co/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/products/a.jpg`;
    assert.equal(validateImageUrl(url), true);
    assert.equal(validateImageUrl(`http://project.supabase.co/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/a.jpg`), false);
    assert.equal(validateImageUrl("https://other.supabase.co/storage/v1/object/public/product-images/a.jpg"), false);
    assert.equal(productFormSchema.safeParse({ ...product, imageUrl: url }).success, true);
  } finally {
    if (previous === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = previous;
    }
  }
});

test("upload helpers enforce MIME, size, folder, and public URL shape", () => {
  assert.equal(PRODUCT_IMAGES_BUCKET, "product-images");
  assert.equal(PRODUCT_IMAGE_MAX_BYTES, 5 * 1024 * 1024);
  assert.deepEqual([...PRODUCT_IMAGE_MIME_TYPES], ["image/jpeg", "image/png", "image/webp", "image/avif"]);

  assert.equal(catalogImageFolder("products"), "products");
  assert.equal(catalogImageFolder("journal"), "journal");
  assert.equal(catalogImageFolder("other"), null);
  assert.equal(catalogImageObjectPath("products", "image/webp", "abc"), "products/abc.webp");
  assert.equal(
    publicObjectUrl("https://project.supabase.co/", PRODUCT_IMAGES_BUCKET, "journal/x.png"),
    "https://project.supabase.co/storage/v1/object/public/product-images/journal/x.png",
  );
  assert.equal(uploadImageRejection(null), "Choose an image to upload.");
  assert.equal(uploadImageRejection({ size: 10, type: "application/pdf" }), mimeRejection);
  assert.equal(uploadImageRejection({ size: 0, type: "image/png" }), "That file is empty.");
  assert.equal(
    uploadImageRejection({ size: PRODUCT_IMAGE_MAX_BYTES + 1, type: "image/png" }),
    "Images must be 5 MB or smaller.",
  );
  assert.equal(uploadImageRejection({ size: 12, type: "image/jpeg" }), null);
});

test("uploadImageRejection refuses oversize and disallowed mimes with a clean error", () => {
  assert.equal(
    uploadImageRejection({ size: PRODUCT_IMAGE_MAX_BYTES + 1, type: "image/jpeg" }),
    "Images must be 5 MB or smaller.",
  );
  assert.equal(uploadImageRejection({ size: 2048, type: "image/gif" }), mimeRejection);
  assert.equal(uploadImageRejection({ size: 2048, type: "image/svg+xml" }), mimeRejection);
  assert.equal(uploadImageRejection({ size: 2048, type: "application/pdf" }), mimeRejection);
  assert.equal(isProductImageMime("image/gif"), false);
  assert.equal(isProductImageMime("image/svg+xml"), false);
});

// Declared MIME only — helpers do not inspect file bytes or filenames.
test("uploadImageRejection refuses non-allow-listed MIME image/jpg", () => {
  assert.equal(uploadImageRejection({ size: 2048, type: "image/jpg" }), mimeRejection);
  assert.equal(isProductImageMime("image/jpg"), false);
});

test("uploadImageRejection accepts exactly 5 MB and each allowed MIME", () => {
  for (const type of PRODUCT_IMAGE_MIME_TYPES) {
    assert.equal(isProductImageMime(type), true, type);
    assert.equal(uploadImageRejection({ size: PRODUCT_IMAGE_MAX_BYTES, type }), null, type);
    assert.equal(uploadImageRejection({ size: 1, type }), null, type);
  }
});

test("parseCatalogImageUploadMeta accepts exactly 5 MB and rejects 5 MB + 1 for signed uploads", () => {
  const base = { folder: "products" as const, fileName: "leaf.png", type: "image/png" as const };
  const allowed = parseCatalogImageUploadMeta({ ...base, size: PRODUCT_IMAGE_MAX_BYTES });
  assert.equal(allowed.ok, true);
  if (allowed.ok) {
    assert.equal(allowed.data.size, PRODUCT_IMAGE_MAX_BYTES);
  }
  const tooBig = parseCatalogImageUploadMeta({ ...base, size: PRODUCT_IMAGE_MAX_BYTES + 1 });
  assert.equal(tooBig.ok, false);
  if (!tooBig.ok) {
    assert.equal(tooBig.error, "Images must be 5 MB or smaller.");
  }
});

test("parseCatalogImageUploadMeta rejects disallowed MIME for the signed upload action", () => {
  const gif = parseCatalogImageUploadMeta({
    folder: "products",
    fileName: "leaf.gif",
    type: "image/gif",
    size: 2048,
  });
  assert.equal(gif.ok, false);
  if (!gif.ok) {
    assert.equal(gif.error, mimeRejection);
  }
  for (const type of PRODUCT_IMAGE_MIME_TYPES) {
    const ok = parseCatalogImageUploadMeta({
      folder: "journal",
      fileName: `leaf.${type.split("/")[1]}`,
      type,
      size: 12,
    });
    assert.equal(ok.ok, true, type);
  }
});

test("journal shares the product-images bucket under the journal folder with the same rules", () => {
  const previous = process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
  try {
    assert.equal(catalogImageFolder("journal"), "journal");
    assert.equal(catalogImageObjectPath("journal", "image/avif", "essay-1"), "journal/essay-1.avif");
    const journalUrl = publicObjectUrl(
      "https://project.supabase.co",
      PRODUCT_IMAGES_BUCKET,
      catalogImageObjectPath("journal", "image/png", "essay-1"),
    );
    assert.equal(
      journalUrl,
      "https://project.supabase.co/storage/v1/object/public/product-images/journal/essay-1.png",
    );
    assert.equal(validateImageUrl(journalUrl), true);
    assert.equal(journalFormSchema.safeParse({ ...essay, imageUrl: journalUrl }).success, true);
    // Same rejection helper the journal upload path uses for MIME and size.
    assert.equal(uploadImageRejection({ size: 100, type: "image/gif" }), mimeRejection);
    assert.equal(uploadImageRejection({ size: PRODUCT_IMAGE_MAX_BYTES, type: "image/webp" }), null);
  } finally {
    if (previous === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = previous;
    }
  }
});
