import { limitCatalog } from "@/lib/security/limits";
import { sitePackagesHandler } from "@/lib/catalog/handlers";

type Context = { params: Promise<{ slug: string }> };

export const GET = async (request: Request, { params }: Context) =>
  limitCatalog(request, async () => sitePackagesHandler(request, (await params).slug));
