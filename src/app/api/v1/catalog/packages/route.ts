import { listPackagesHandler } from "@/lib/catalog/handlers";

export const GET = (request: Request) => listPackagesHandler(request);
