import { packageDetailHandler } from "@/lib/catalog/handlers";

type Context = { params: Promise<{ slug: string }> };

export const GET = async (request: Request, { params }: Context) =>
  packageDetailHandler(request, (await params).slug);
