/**
 * Pure transactional email template renderer (Phase 3 Wave 3B PR 3B.2).
 * Every dynamic value is HTML-escaped so payload data cannot inject markup.
 */

/** Templates allowed by the outbox pipeline (hooks land in 3B.4 / 3B.5). */
export const EMAIL_TEMPLATES = [
  "order_confirmation",
  "payment_failed",
  "order_expired",
  "shipment_booked",
  "order_cancelled",
  "order_returned",
] as const;

export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number];

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

export function isEmailTemplate(value: string): value is EmailTemplate {
  return (EMAIL_TEMPLATES as readonly string[]).includes(value);
}

/** Escape text for safe insertion into HTML. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function asString(payload: Record<string, unknown>, key: string): string {
  const raw = payload[key];
  if (typeof raw === "string") return raw.replace(/[\r\n]+/g, " ").trim();
  if (typeof raw === "number" && Number.isFinite(raw)) return String(raw);
  return "";
}

function orderLabel(payload: Record<string, unknown>): string {
  const idText = asString(payload, "orderIdText") || asString(payload, "orderNumber");
  if (idText) return idText;
  const orderId = asString(payload, "orderId");
  if (orderId) return orderId.slice(0, 8);
  return "your order";
}

function customerName(payload: Record<string, unknown>): string {
  return asString(payload, "fullName") || asString(payload, "name") || "friend";
}

function wrapHtml(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f7f3eb;color:#1f1a14;font-family:Georgia,'Times New Roman',serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f3eb;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf8;border:1px solid #e6ddd0;padding:28px 24px;">
        <tr><td style="font-size:13px;letter-spacing:0.12em;text-transform:uppercase;color:#6b5c4c;">Earthhitta</td></tr>
        <tr><td style="padding-top:12px;font-size:22px;line-height:1.3;">${escapeHtml(title)}</td></tr>
        <tr><td style="padding-top:16px;font-size:16px;line-height:1.6;color:#3a3228;">${bodyHtml}</td></tr>
        <tr><td style="padding-top:28px;font-size:13px;line-height:1.5;color:#6b5c4c;">With care from the Earthhitta apothecary.</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function paragraph(...parts: string[]): string {
  return `<p style="margin:0 0 12px;">${parts.join("")}</p>`;
}

/**
 * Render a known outbox template into subject / html / text.
 * Throws a generic error for unknown templates (no payload dump).
 */
export function renderEmailTemplate(
  template: string,
  payload: Record<string, unknown> = {},
): RenderedEmail {
  if (!isEmailTemplate(template)) {
    throw new Error("Unknown email template.");
  }

  const name = escapeHtml(customerName(payload));
  const order = escapeHtml(orderLabel(payload));
  const awb = escapeHtml(asString(payload, "awb"));
  const courier = escapeHtml(asString(payload, "courier"));

  switch (template) {
    case "order_confirmation": {
      const subject = `Your Earthhitta order ${orderLabel(payload)} is confirmed`;
      const bodyHtml = [
        paragraph(`Dear ${name},`),
        paragraph(
          `Thank you for your order `,
          `<strong>${order}</strong>`,
          `. Payment is confirmed and our apothecary is preparing your parcel.`,
        ),
        paragraph(`We will write again when the courier airway bill is ready.`),
      ].join("");
      const text = [
        `Dear ${customerName(payload)},`,
        ``,
        `Thank you for your order ${orderLabel(payload)}. Payment is confirmed and our apothecary is preparing your parcel.`,
        `We will write again when the courier airway bill is ready.`,
        ``,
        `With care from the Earthhitta apothecary.`,
      ].join("\n");
      return { subject, html: wrapHtml("Order confirmed", bodyHtml), text };
    }
    case "payment_failed": {
      const subject = `Payment did not complete for Earthhitta order ${orderLabel(payload)}`;
      const bodyHtml = [
        paragraph(`Dear ${name},`),
        paragraph(
          `We could not complete payment for order `,
          `<strong>${order}</strong>`,
          `. No charge was kept for this attempt.`,
        ),
        paragraph(
          `You can try again from your account while the order is still open, or place a fresh order when you are ready.`,
        ),
      ].join("");
      const text = [
        `Dear ${customerName(payload)},`,
        ``,
        `We could not complete payment for order ${orderLabel(payload)}. No charge was kept for this attempt.`,
        `You can try again from your account while the order is still open, or place a fresh order when you are ready.`,
        ``,
        `With care from the Earthhitta apothecary.`,
      ].join("\n");
      return { subject, html: wrapHtml("Payment not completed", bodyHtml), text };
    }
    case "order_expired": {
      const subject = `Earthhitta order ${orderLabel(payload)} has expired`;
      const bodyHtml = [
        paragraph(`Dear ${name},`),
        paragraph(
          `Order `,
          `<strong>${order}</strong>`,
          ` expired before payment was completed. Reserved stock has been released.`,
        ),
        paragraph(`You are welcome to place a new order whenever you like.`),
      ].join("");
      const text = [
        `Dear ${customerName(payload)},`,
        ``,
        `Order ${orderLabel(payload)} expired before payment was completed. Reserved stock has been released.`,
        `You are welcome to place a new order whenever you like.`,
        ``,
        `With care from the Earthhitta apothecary.`,
      ].join("\n");
      return { subject, html: wrapHtml("Order expired", bodyHtml), text };
    }
    case "shipment_booked": {
      const trackingBits: string[] = [];
      if (awb) trackingBits.push(`airway bill <strong>${awb}</strong>`);
      if (courier) trackingBits.push(`courier <strong>${courier}</strong>`);
      const trackingHtml =
        trackingBits.length > 0
          ? paragraph(`Tracking: ${trackingBits.join(", ")}.`)
          : paragraph(`Your courier booking is confirmed. Tracking details will follow shortly.`);
      const subject = `Earthhitta order ${orderLabel(payload)} is on its way`;
      const bodyHtml = [
        paragraph(`Dear ${name},`),
        paragraph(
          `Good news — order `,
          `<strong>${order}</strong>`,
          ` has been handed to the courier.`,
        ),
        trackingHtml,
      ].join("");
      const textLines = [
        `Dear ${customerName(payload)},`,
        ``,
        `Good news — order ${orderLabel(payload)} has been handed to the courier.`,
      ];
      if (asString(payload, "awb") || asString(payload, "courier")) {
        const parts = [];
        if (asString(payload, "awb")) parts.push(`airway bill ${asString(payload, "awb")}`);
        if (asString(payload, "courier")) parts.push(`courier ${asString(payload, "courier")}`);
        textLines.push(`Tracking: ${parts.join(", ")}.`);
      } else {
        textLines.push(`Your courier booking is confirmed. Tracking details will follow shortly.`);
      }
      textLines.push(``, `With care from the Earthhitta apothecary.`);
      return { subject, html: wrapHtml("Parcel booked", bodyHtml), text: textLines.join("\n") };
    }
    case "order_cancelled": {
      const subject = `Earthhitta order ${orderLabel(payload)} was cancelled`;
      const bodyHtml = [
        paragraph(`Dear ${name},`),
        paragraph(
          `Order `,
          `<strong>${order}</strong>`,
          ` has been cancelled. If a payment was captured, our desk will handle any out-of-band refund separately.`,
        ),
        paragraph(`Write to us if you have questions about this order.`),
      ].join("");
      const text = [
        `Dear ${customerName(payload)},`,
        ``,
        `Order ${orderLabel(payload)} has been cancelled. If a payment was captured, our desk will handle any out-of-band refund separately.`,
        `Write to us if you have questions about this order.`,
        ``,
        `With care from the Earthhitta apothecary.`,
      ].join("\n");
      return { subject, html: wrapHtml("Order cancelled", bodyHtml), text };
    }
    case "order_returned": {
      const subject = `Earthhitta order ${orderLabel(payload)} return confirmed`;
      const bodyHtml = [
        paragraph(`Dear ${name},`),
        paragraph(
          `We have confirmed the return for order `,
          `<strong>${order}</strong>`,
          `. Stock has been restored in our apothecary.`,
        ),
        paragraph(`Thank you for shopping with Earthhitta.`),
      ].join("");
      const text = [
        `Dear ${customerName(payload)},`,
        ``,
        `We have confirmed the return for order ${orderLabel(payload)}. Stock has been restored in our apothecary.`,
        `Thank you for shopping with Earthhitta.`,
        ``,
        `With care from the Earthhitta apothecary.`,
      ].join("\n");
      return { subject, html: wrapHtml("Return confirmed", bodyHtml), text };
    }
  }
}
