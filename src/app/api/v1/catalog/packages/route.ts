import { limitCatalog } from "@/lib/security/limits";
import { listPackagesHandler } from "@/lib/catalog/handlers";

export const GET = (request: Request) => limitCatalog(request, () => listPackagesHandler(request));
