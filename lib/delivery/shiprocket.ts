const base = "https://apiv2.shiprocket.in/v1/external";

export function shiprocketConfigured(): boolean {
  return Boolean(
    process.env.SHIPROCKET_EMAIL &&
      process.env.SHIPROCKET_PASSWORD &&
      process.env.SHIPROCKET_PICKUP_LOCATION,
  );
}

async function token(): Promise<string> {
  const response = await fetch(`${base}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: process.env.SHIPROCKET_EMAIL,
      password: process.env.SHIPROCKET_PASSWORD,
    }),
  });
  const body = (await response.json()) as { token?: string; message?: string };
  if (!response.ok || !body.token) {
    throw new Error(body.message ?? `Shiprocket login failed (${response.status}).`);
  }
  return body.token;
}

export interface ShiprocketLine {
  name: string;
  sku: string;
  units: number;
  sellingPriceRupees: number;
}

export interface ShiprocketBooking {
  orderId: string;
  orderDate: string;
  name: string;
  lastName: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  email: string;
  phone: string;
  subtotalRupees: number;
  weightKg: number;
  lines: ShiprocketLine[];
}

export async function createShiprocketOrder(booking: ShiprocketBooking): Promise<{
  providerOrderId: string;
  awb: string | null;
  courier: string | null;
}> {
  if (!shiprocketConfigured()) {
    throw new Error("Shiprocket is not configured.");
  }
  const access = await token();
  const response = await fetch(`${base}/orders/create/adhoc`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${access}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      order_id: booking.orderId,
      order_date: booking.orderDate,
      pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION,
      billing_customer_name: booking.name,
      billing_last_name: booking.lastName,
      billing_address: booking.address,
      billing_city: booking.city,
      billing_pincode: booking.pincode,
      billing_state: booking.state,
      billing_country: booking.country,
      billing_email: booking.email,
      billing_phone: booking.phone,
      shipping_is_billing: true,
      order_items: booking.lines.map((line) => ({
        name: line.name,
        sku: line.sku,
        units: line.units,
        selling_price: line.sellingPriceRupees,
      })),
      payment_method: "Prepaid",
      sub_total: booking.subtotalRupees,
      length: 12,
      breadth: 10,
      height: 8,
      weight: booking.weightKg,
    }),
  });
  const body = (await response.json()) as {
    order_id?: number | string;
    shipment_id?: number;
    awb_code?: string;
    courier_name?: string;
    message?: string;
  };
  if (!response.ok || body.order_id == null) {
    throw new Error(body.message ?? `Shiprocket did not book the shipment (${response.status}).`);
  }
  return {
    providerOrderId: String(body.order_id),
    awb: body.awb_code ?? null,
    courier: body.courier_name ?? null,
  };
}

export async function shiprocketTrack(awb: string): Promise<string> {
  const access = await token();
  const response = await fetch(`${base}/courier/track/awb/${encodeURIComponent(awb)}`, {
    headers: { authorization: `Bearer ${access}` },
  });
  const body = (await response.json()) as {
    tracking_data?: { shipment_status?: string | number; shipment_track?: { current_status?: string }[] };
    message?: string;
  };
  if (!response.ok) {
    throw new Error(body.message ?? `Shiprocket tracking failed (${response.status}).`);
  }
  return body.tracking_data?.shipment_track?.[0]?.current_status ?? String(body.tracking_data?.shipment_status ?? "booked");
}
