// feature: email-templates
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMAIL_TEMPLATES,
  escapeHtml,
  isEmailTemplate,
  renderEmailTemplate,
} from "../../lib/email/templates.ts";

const ALL_TEMPLATES = [
  "order_confirmation",
  "payment_failed",
  "order_expired",
  "shipment_booked",
  "order_cancelled",
  "order_returned",
] as const;

test("EMAIL_TEMPLATES lists exactly the six outbox templates", () => {
  assert.deepEqual([...EMAIL_TEMPLATES], [...ALL_TEMPLATES]);
  for (const name of ALL_TEMPLATES) {
    assert.equal(isEmailTemplate(name), true);
  }
  assert.equal(isEmailTemplate("unknown_template"), false);
  assert.equal(isEmailTemplate("order-confirmation"), false);
});

test("escapeHtml escapes ampersand, angle brackets, quotes, and apostrophes", () => {
  assert.equal(
    escapeHtml(`<script>alert("x")</script> & 'y'`),
    "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;",
  );
});

test("every template renders subject, html, and text with graceful missing payload defaults", () => {
  for (const template of ALL_TEMPLATES) {
    const rendered = renderEmailTemplate(template, {});
    assert.equal(typeof rendered.subject, "string");
    assert.equal(rendered.subject.length > 0, true);
    assert.equal(rendered.subject.includes("your order"), true);
    assert.equal(rendered.html.includes("<!DOCTYPE html>"), true);
    assert.equal(rendered.html.includes("Earthhitta"), true);
    assert.equal(rendered.html.includes("Dear friend,"), true);
    assert.equal(rendered.text.includes("Dear friend,"), true);
    assert.equal(rendered.text.includes("With care from the Earthhitta apothecary."), true);
  }
});

test("order_confirmation uses orderIdText and fullName in subject, html, and text", () => {
  const rendered = renderEmailTemplate("order_confirmation", {
    fullName: "Asha Rao",
    orderIdText: "EH-1001",
  });
  assert.equal(rendered.subject, "Your Earthhitta order EH-1001 is confirmed");
  assert.equal(rendered.html.includes("Dear Asha Rao,"), true);
  assert.equal(rendered.html.includes("<strong>EH-1001</strong>"), true);
  assert.equal(rendered.text.includes("Dear Asha Rao,"), true);
  assert.equal(rendered.text.includes("Thank you for your order EH-1001."), true);
});

test("payment_failed, order_expired, order_cancelled, and order_returned use orderNumber fallbacks", () => {
  const cases = [
    {
      template: "payment_failed" as const,
      subject: "Payment did not complete for Earthhitta order EH-9",
      htmlNeedle: "Payment not completed",
    },
    {
      template: "order_expired" as const,
      subject: "Earthhitta order EH-9 has expired",
      htmlNeedle: "Order expired",
    },
    {
      template: "order_cancelled" as const,
      subject: "Earthhitta order EH-9 was cancelled",
      htmlNeedle: "Order cancelled",
    },
    {
      template: "order_returned" as const,
      subject: "Earthhitta order EH-9 return confirmed",
      htmlNeedle: "Return confirmed",
    },
  ];

  for (const item of cases) {
    const rendered = renderEmailTemplate(item.template, {
      name: "Riya",
      orderNumber: "EH-9",
    });
    assert.equal(rendered.subject, item.subject);
    assert.equal(rendered.html.includes(item.htmlNeedle), true);
    assert.equal(rendered.html.includes("<strong>EH-9</strong>"), true);
    assert.equal(rendered.text.includes("Dear Riya,"), true);
    assert.equal(rendered.text.includes("EH-9"), true);
  }
});

test("shipment_booked includes AWB and courier when present, and a fallback when missing", () => {
  const withTracking = renderEmailTemplate("shipment_booked", {
    fullName: "Dev",
    orderIdText: "EH-55",
    awb: "AWB123",
    courier: "Delhivery",
  });
  assert.equal(withTracking.subject, "Earthhitta order EH-55 is on its way");
  assert.equal(withTracking.html.includes("airway bill <strong>AWB123</strong>"), true);
  assert.equal(withTracking.html.includes("courier <strong>Delhivery</strong>"), true);
  assert.equal(
    withTracking.text.includes("Tracking: airway bill AWB123, courier Delhivery."),
    true,
  );

  const withoutTracking = renderEmailTemplate("shipment_booked", {
    orderId: "abcdef12-3456-7890-abcd-ef1234567890",
  });
  assert.equal(withoutTracking.subject.includes("abcdef12"), true);
  assert.equal(
    withoutTracking.html.includes(
      "Your courier booking is confirmed. Tracking details will follow shortly.",
    ),
    true,
  );
  assert.equal(
    withoutTracking.text.includes(
      "Your courier booking is confirmed. Tracking details will follow shortly.",
    ),
    true,
  );
});

test("dynamic payload values are HTML-escaped in html output but remain literal in text", () => {
  const evil = {
    fullName: `Asha <script>alert("x")</script> & 'Riya'`,
    orderIdText: `EH-<b>1</b> & "2"`,
    awb: `AWB<"&>`,
    courier: `Fast's`,
  };

  for (const template of ALL_TEMPLATES) {
    const payload =
      template === "shipment_booked"
        ? evil
        : { fullName: evil.fullName, orderIdText: evil.orderIdText };
    const rendered = renderEmailTemplate(template, payload);

    assert.equal(rendered.html.includes("<script>"), false);
    assert.equal(rendered.html.includes('alert("x")'), false);
    assert.equal(rendered.html.includes("&lt;script&gt;"), true);
    assert.equal(rendered.html.includes("&amp;"), true);
    assert.equal(rendered.html.includes("&quot;"), true);
    assert.equal(rendered.html.includes("&#39;"), true);
    assert.equal(rendered.html.includes("<b>1</b>"), false);
    assert.equal(rendered.html.includes("&lt;b&gt;1&lt;/b&gt;"), true);

    // Plain text keeps the raw characters (not HTML context).
    assert.equal(rendered.text.includes(evil.fullName), true);
    assert.equal(rendered.text.includes(evil.orderIdText), true);
  }
});

test("CR and LF in payload strings are stripped so subjects stay single-line", () => {
  const rendered = renderEmailTemplate("order_confirmation", {
    fullName: "Asha\r\nRao",
    orderIdText: "EH-\n1001\r",
  });

  assert.equal(rendered.subject.includes("\n"), false);
  assert.equal(rendered.subject.includes("\r"), false);
  assert.equal(rendered.subject, "Your Earthhitta order EH- 1001 is confirmed");
  assert.equal(rendered.html.includes("Dear Asha Rao,"), true);
  assert.equal(rendered.html.includes("<strong>EH- 1001</strong>"), true);
  assert.equal(rendered.text.includes("Dear Asha Rao,"), true);
  assert.equal(rendered.text.includes("EH- 1001"), true);

  for (const template of ALL_TEMPLATES) {
    const subject = renderEmailTemplate(template, {
      orderIdText: "EH\r\n-77",
      fullName: "Dev\nUser",
      awb: "AWB\n1",
      courier: "Fast\rCourier",
    }).subject;
    assert.equal(subject.includes("\n"), false, `${template} subject has LF`);
    assert.equal(subject.includes("\r"), false, `${template} subject has CR`);
    assert.equal(subject.includes("EH -77"), true);
  }
});

test("unknown templates throw a generic error that does not dump the payload", () => {
  const secret = "rzp_live_should_never_appear";
  assert.throws(
    () =>
      renderEmailTemplate("not_a_real_template", {
        token: secret,
        body: "<script>leak</script>",
      }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, "Unknown email template.");
      assert.equal(error.message.includes(secret), false);
      assert.equal(error.message.includes("<script>"), false);
      return true;
    },
  );
});