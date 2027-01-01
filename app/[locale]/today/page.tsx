import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";
import { courseContent } from "@/lib/course";
import { reviewCards } from "@/lib/reviewData";
import TodayView from "@/components/today/TodayView";
import ClientMessages from "@/components/ClientMessages";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Today" });
  return {
    title: `${t("title")} – Deutsch Lernen`,
    description: t("subtitle"),
    alternates: pageAlternates(locale, "/today"),
    // The learner's own session: nothing to index.
    robots: { index: false, follow: true },
  };
}

/** The daily session, in focus mode (no site header / bottom nav, see globals.css). */
export default async function TodayPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <ClientMessages
      namespaces={["Arcade", "Articles", "Category", "Explain", "Grammar", "Review", "Speak", "Speech", "Today", "TopicPractice", "Ui", "Units", "Vocabulary"]}
    >
      <div data-focus-mode>
        <TodayView cards={reviewCards} content={courseContent(reviewCards)} />
      </div>
    </ClientMessages>
  );
}
