import { listZonesHandler } from "@/lib/catalog/handlers";

export const GET = (request: Request) => listZonesHandler(request);
