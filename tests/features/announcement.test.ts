// feature: announcement
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatAnnouncement, MINIMUM_ORDER_TOKEN } from "../../lib/announcement.ts";

test("announcement without a token is returned unchanged", () => {
  assert.equal(
    formatAnnouncement("Handcrafted in Small Batches", 19900),
    "Handcrafted in Small Batches",
  );
});

test("{{minimum_order}} resolves from store_settings.minimum_order_cents", () => {
  assert.equal(
    formatAnnouncement(
      `Complimentary ritual sample with all orders over ${MINIMUM_ORDER_TOKEN}`,
      19900,
    ),
    "Complimentary ritual sample with all orders over ₹199.00",
  );
  assert.equal(
    formatAnnouncement(`Orders over ${MINIMUM_ORDER_TOKEN}`, 25000),
    "Orders over ₹250.00",
  );
});

test("missing or empty announcement stays safe for the chrome", () => {
  assert.equal(formatAnnouncement(null, 19900), "");
  assert.equal(formatAnnouncement(undefined, 19900), "");
  assert.equal(formatAnnouncement("   ", 19900), "");
});

test("a token with no usable minimum order drops the over-amount phrase", () => {
  assert.equal(
    formatAnnouncement(`Sample with all orders over ${MINIMUM_ORDER_TOKEN}`, null),
    "Sample with all orders",
  );
  assert.equal(
    formatAnnouncement(`Sample over ${MINIMUM_ORDER_TOKEN}`, undefined),
    "Sample",
  );
  assert.equal(
    formatAnnouncement(`Sample over ${MINIMUM_ORDER_TOKEN}`, -1),
    "Sample",
  );
  assert.equal(
    formatAnnouncement(`Sample over ${MINIMUM_ORDER_TOKEN}`, 0),
    "Sample",
  );
});
