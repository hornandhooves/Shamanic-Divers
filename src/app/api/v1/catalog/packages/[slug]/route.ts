import { limitCatalog } from "@/lib/security/limits";
import { packageDetailHandler } from "@/lib/catalog/handlers";

type Context = { params: Promise<{ slug: string }> };

export const GET = async (request: Request, { params }: Context) =>
  limitCatalog(request, async () => packageDetailHandler(request, (await params).slug));
