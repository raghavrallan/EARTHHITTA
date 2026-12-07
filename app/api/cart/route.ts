import { NextResponse } from "next/server";
import { z } from "zod";
import { addToCart } from "@/app/actions";
import { getCart } from "@/lib/queries/commerce";

export async function GET() {
  const cart = await getCart();
  return Response.json(cart);
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = z.object({ productId: z.uuid(), quantity: z.number().int().min(1).max(10).optional() }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a formulation." }, { status: 400 });
  }

  const result = await addToCart(parsed.data.productId, parsed.data.quantity ?? 1);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.code === "auth" ? 401 : 400 });
  }
  const cart = await getCart();
  return NextResponse.json(cart);
}
