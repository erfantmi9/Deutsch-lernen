import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";
import { getLesson } from "@/lib/grammar";
import { translateLessons } from "@/lib/translate";
import { vocabById } from "@/lib/vocab";
import TranslateHome from "@/components/translate/TranslateHome";
import ClientMessages from "@/components/ClientMessages";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Translate" });
  return { title: `${t("title")} – Deutsch Lernen`, description: t("subtitle"), alternates: pageAlternates(locale, "/translate") };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lessons = translateLessons.map((l) => ({
    id: l.id,
    order: l.order,
    title: l.title,
    grammar: l.grammar.flatMap((g) => {
      const lesson = getLesson(g.id);
      return lesson ? [lesson.title] : [];
    }),
    words: l.words.map((id) => vocabById.get(id)?.word ?? id),
  }));
  return (
    <ClientMessages namespaces={["Translate"]}>
      <TranslateHome lessons={lessons} />
    </ClientMessages>
  );
}
