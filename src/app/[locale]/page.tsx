import { getTranslations, setRequestLocale } from "next-intl/server";
import { isLocale } from "@/i18n/routing";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ locale: string }> };

/**
 * Placeholder shell only (ADR 0004). Real screens start after the SDW-17 prototype is signed off.
 */
export default async function HomePlaceholder({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("shell");

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-semibold">{t("title")}</h1>
      <p>{t("subtitle")}</p>
    </main>
  );
}
