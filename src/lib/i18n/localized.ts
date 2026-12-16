import type { Locale } from "@/i18n/routing";

/**
 * Reads a localized JSONB map ({ en, es, fr, de, ru }) and falls back to `en`, then to "".
 * Empty or whitespace-only strings count as missing.
 */
export function pickLocalized(value: unknown, locale: Locale): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return "";
  const map = value as Record<string, unknown>;
  for (const key of [locale, "en"]) {
    const candidate = map[key];
    if (typeof candidate === "string" && candidate.trim() !== "") return candidate;
  }
  return "";
}
