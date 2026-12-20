import { limitCatalog } from "@/lib/security/limits";
import { listZonesHandler } from "@/lib/catalog/handlers";

export const GET = (request: Request) => limitCatalog(request, () => listZonesHandler(request));
