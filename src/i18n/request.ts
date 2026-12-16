import { getRequestConfig } from "next-intl/server";
import { isLocale, DEFAULT_LOCALE } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = requested && isLocale(requested) ? requested : DEFAULT_LOCALE;

  // English is the source of truth: other locales are layered over it so a missing key falls back to `en`.
  const base = (await import("../../messages/en.json")).default;
  const localized =
    locale === DEFAULT_LOCALE ? base : (await import(`../../messages/${locale}.json`)).default;

  return { locale, messages: mergeMessages(base, localized) };
});

type Messages = { [key: string]: string | Messages };

function mergeMessages(base: Messages, override: Messages): Messages {
  const out: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const existing = out[key];
    out[key] =
      typeof value === "object" && typeof existing === "object"
        ? mergeMessages(existing, value)
        : value;
  }
  return out;
}
