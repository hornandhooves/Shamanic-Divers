import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/types/database";

/**
 * Certification gating (ADR 0005). The database decides who may book what (`can_book`, `can_book_group`);
 * this module is the only place the application asks it. Nothing here compares ranks itself.
 */

export const CERT_RANKS = [0, 1, 2, 3] as const;
export type CertRank = (typeof CERT_RANKS)[number];

/** Strict `cert` query value: exactly one digit 0 to 3. Rejects "", " 1", "1.0", "abc", "-1", "7". */
export const CertRankSchema = z
  .string()
  .regex(/^[0-3]$/, "cert must be an integer from 0 to 3")
  .transform((value) => Number(value) as CertRank);

export type CertParse = { ok: true; cert: CertRank | null } | { ok: false };

/** Absent means "no diver context" (nothing locked). Present but invalid is an error, never a guess. */
export function parseCertParam(raw: string | null): CertParse {
  if (raw === null) return { ok: true, cert: null };
  const parsed = CertRankSchema.safeParse(raw);
  return parsed.success ? { ok: true, cert: parsed.data } : { ok: false };
}

/** Thrown when a diver's certification does not allow the requested package. Maps to HTTP 403. */
export class CertTooLowError extends Error {
  readonly code = "CERT_TOO_LOW";
  readonly status = 403;

  constructor(readonly packageId: string) {
    super("The certification level of at least one diver does not allow this package.");
    this.name = "CertTooLowError";
  }
}

/**
 * Asks the database whether a whole group may book a package (the least-certified diver decides).
 * Fails closed: an empty list, an invalid rank or any database error means "cannot book".
 */
export async function assertGroupCanBook(
  client: SupabaseClient<Database>,
  packageId: string,
  certRanks: readonly number[],
): Promise<void> {
  const { data, error } = await client.rpc("can_book_group", {
    p_package_id: packageId,
    p_cert_ranks: [...certRanks],
  });
  if (error) throw error;
  if (data !== true) throw new CertTooLowError(packageId);
}

/** Splits items into bookable and locked, keeping order. The wizard only recommends from `available`. */
export function splitByLock<T extends { locked: boolean }>(
  items: readonly T[],
): { available: T[]; locked: T[] } {
  const available: T[] = [];
  const locked: T[] = [];
  for (const item of items) (item.locked ? locked : available).push(item);
  return { available, locked };
}
