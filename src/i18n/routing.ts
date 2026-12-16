import { defineRouting } from "next-intl/routing";

export const LOCALES = ["en", "es", "fr", "de", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Dive briefings and guide assignment use only these languages (not the UI language). */
export const BRIEFING_LANGUAGES = ["en", "es"] as const;
export type BriefingLanguage = (typeof BRIEFING_LANGUAGES)[number];

export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "always",
});

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}
