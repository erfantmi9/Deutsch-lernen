import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";
import NumbersDrill from "@/components/NumbersDrill";
import ClientMessages from "@/components/ClientMessages";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Numbers" });
  return {
    title: `${t("practiceTitle")} – Deutsch Lernen`,
    description: t("subtitle"),
    alternates: pageAlternates(locale, "/numbers/practice"),
    // The drill of the /numbers page: that page is the one to index.
    robots: { index: false, follow: true },
  };
}

/** Numbers practice on its own short page, in focus mode (no site header / bottom nav, see globals.css). */
export default async function NumbersPracticePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <ClientMessages namespaces={["Grammar", "Numbers", "Ui"]}>
      <div data-focus-mode>
        <NumbersDrill />
      </div>
    </ClientMessages>
  );
}
