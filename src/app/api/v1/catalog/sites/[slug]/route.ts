import { siteDetailHandler } from "@/lib/catalog/handlers";

type Context = { params: Promise<{ slug: string }> };

export const GET = async (request: Request, { params }: Context) =>
  siteDetailHandler(request, (await params).slug);
