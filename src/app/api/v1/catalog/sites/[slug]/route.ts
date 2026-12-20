import { limitCatalog } from "@/lib/security/limits";
import { siteDetailHandler } from "@/lib/catalog/handlers";

type Context = { params: Promise<{ slug: string }> };

export const GET = async (request: Request, { params }: Context) =>
  limitCatalog(request, async () => siteDetailHandler(request, (await params).slug));
