import { listSitesHandler } from "@/lib/catalog/handlers";

export const GET = (request: Request) => listSitesHandler(request);
