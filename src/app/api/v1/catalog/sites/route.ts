import { limitCatalog } from "@/lib/security/limits";
import { listSitesHandler } from "@/lib/catalog/handlers";

export const GET = (request: Request) => limitCatalog(request, () => listSitesHandler(request));
