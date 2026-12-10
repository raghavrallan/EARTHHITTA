// feature: product-images
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PRODUCT_IMAGES_BUCKET,
  PRODUCT_IMAGE_MAX_BYTES,
  catalogImageFolder,
  catalogImageObjectPath,
  publicObjectUrl,
  uploadImageRejection,
} from "../../lib/storage/product-images.ts";
import { productFormSchema, validateImageUrl } from "../../lib/validation.ts";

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
  assert.equal(catalogImageFolder("products"), "products");
  assert.equal(catalogImageFolder("journal"), "journal");
  assert.equal(catalogImageFolder("other"), null);
  assert.equal(catalogImageObjectPath("products", "image/webp", "abc"), "products/abc.webp");
  assert.equal(
    publicObjectUrl("https://project.supabase.co/", PRODUCT_IMAGES_BUCKET, "journal/x.png"),
    "https://project.supabase.co/storage/v1/object/public/product-images/journal/x.png",
  );
  assert.equal(uploadImageRejection(null), "Choose an image to upload.");
  assert.equal(uploadImageRejection({ size: 10, type: "application/pdf" }), "Use a JPEG, PNG, WebP, or AVIF image.");
  assert.equal(uploadImageRejection({ size: 0, type: "image/png" }), "That file is empty.");
  assert.equal(
    uploadImageRejection({ size: PRODUCT_IMAGE_MAX_BYTES + 1, type: "image/png" }),
    "Images must be 5 MB or smaller.",
  );
  assert.equal(uploadImageRejection({ size: 12, type: "image/jpeg" }), null);
});
