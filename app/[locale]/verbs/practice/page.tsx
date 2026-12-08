import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";
import VerbPractice from "@/components/VerbPractice";
import ClientMessages from "@/components/ClientMessages";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Verbs" });
  return {
    title: `${t("practiceTitle")} – Deutsch Lernen`,
    description: t("subtitle"),
    alternates: pageAlternates(locale, "/verbs/practice"),
    // The drill of the verb list: the list is the one to index.
    robots: { index: false, follow: true },
  };
}

/**
 * Verb practice on its own short page, in focus mode (no site header / bottom nav, see globals.css). The marker is
 * outside the Suspense boundary, so the static HTML is already in focus mode before the filters are read.
 */
export default async function VerbPracticePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Verbs" });
  return (
    <ClientMessages namespaces={["Grammar", "Ui", "Verbs"]}>
      <div data-focus-mode>
        <Suspense
          fallback={
            <div role="status" className="py-16 text-center text-text-muted">
              {t("loading")}
            </div>
          }
        >
          <VerbPractice />
        </Suspense>
      </div>
    </ClientMessages>
  );
}
