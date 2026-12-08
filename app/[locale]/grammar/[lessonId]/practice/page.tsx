import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";
import GrammarExerciseRunner from "@/components/GrammarExerciseRunner";
import { getLesson, getLessonExercises, grammarLessons } from "@/lib/grammar";
import type { Locale } from "@/lib/grammarText";
import ClientMessages from "@/components/ClientMessages";

export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => grammarLessons.map((l) => ({ locale, lessonId: l.id })));
}

type Props = { params: Promise<{ locale: string; lessonId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, lessonId } = await params;
  const lesson = getLesson(lessonId);
  if (!lesson) return {};
  const t = await getTranslations({ locale, namespace: "Grammar" });
  return {
    title: `${t("practiceTitle")}: ${lesson.title[locale as Locale]} – Deutsch Lernen`,
    description: lesson.summary[locale as Locale],
    alternates: pageAlternates(locale, `/grammar/${lessonId}/practice`),
    // The drill of a lesson: the lesson page is the one to index.
    robots: { index: false, follow: true },
  };
}

/**
 * Grammar practice on its own short page, in focus mode (data-focus-mode: no site header, bottom nav or nudges, see
 * globals.css). Nothing on it is fixed to the screen edge, so the on-screen keyboard has nothing to push around.
 */
export default async function GrammarPracticePage({ params }: Props) {
  const { locale, lessonId } = await params;
  setRequestLocale(locale);
  const lesson = getLesson(lessonId);
  if (!lesson) notFound();
  return (
    <ClientMessages namespaces={["Grammar", "Ui"]}>
      <div id="practice" data-focus-mode>
        <GrammarExerciseRunner lessonId={lesson.id} lessonTitle={lesson.title[locale as Locale]} exercises={getLessonExercises(lesson)} />
      </div>
    </ClientMessages>
  );
}
