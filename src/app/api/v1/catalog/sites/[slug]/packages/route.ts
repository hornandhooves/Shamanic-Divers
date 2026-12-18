import { sitePackagesHandler } from "@/lib/catalog/handlers";

type Context = { params: Promise<{ slug: string }> };

export const GET = async (request: Request, { params }: Context) =>
  sitePackagesHandler(request, (await params).slug);
