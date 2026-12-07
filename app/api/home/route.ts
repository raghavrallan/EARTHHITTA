import { getHomeContent } from "@/lib/queries/home";

export async function GET() {
  const content = await getHomeContent();
  return Response.json(content);
}
