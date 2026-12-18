import type { Database } from "@/types/database";

export type PackageRow = Database["public"]["Functions"]["catalog_packages"]["Returns"][number];
export type SiteRow = Database["public"]["Functions"]["catalog_sites"]["Returns"][number];

/** Public API shape (snake_case, as documented in SDW-27). Text is already resolved to one locale. */
export type PackageItem = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  kind: PackageRow["kind"];
  zone: PackageRow["zone"];
  tank_count: number;
  price_cents: number;
  currency: string;
  min_cert_rank: number;
  /** True when the requested diver rank may not book this package. Never bookable when true. */
  locked: boolean;
  /** True if any site in the package needs a buoyancy check (for example Dreamgate). */
  is_delicate: boolean;
  /** True if any site is a cenote: guides cannot film inside cenotes. */
  no_filming: boolean;
  requires_cave_guide: boolean;
  site_slugs: string[];
};

export type SiteItem = {
  id: string;
  slug: string;
  name: string;
  zone: SiteRow["zone"];
  site_type: SiteRow["site_type"];
  min_cert_rank: number;
  locked: boolean;
  max_depth_m: number | null;
  summary: string;
  description: string | null;
  highlights: string[];
  is_delicate: boolean;
  buoyancy_notice: string | null;
  no_filming: boolean;
  requires_cave_guide: boolean;
};
