import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";
import { dictationWords } from "@/lib/dictation";
import { getLesson } from "@/lib/grammar";
import { getTranslateLesson, nextTranslateLesson, translateLessons } from "@/lib/translate";
import { buildVerbForms } from "@/lib/translateCheck";
import { getVerb, perfektForms, verbs } from "@/lib/verbs";
import { vocabById } from "@/lib/vocab";
import TranslateLessonView from "@/components/translate/TranslateLessonView";
import type { LessonVerb, LessonWord } from "@/components/translate/TranslateLessonView";
import type { I18n3 } from "@/types/common";
import ClientMessages from "@/components/ClientMessages";

export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => translateLessons.map((l) => ({ locale, lessonId: l.id })));
}

type Props = { params: Promise<{ locale: string; lessonId: string }> };
type Locale = "en" | "fa" | "de";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, lessonId } = await params;
  const lesson = getTranslateLesson(lessonId);
  if (!lesson) return {};
  return { title: `${lesson.title[locale as Locale]} – Deutsch Lernen`, alternates: pageAlternates(locale, `/translate/${lessonId}`) };
}

const allForms = buildVerbForms(verbs);

export default async function Page({ params }: Props) {
  const { locale, lessonId } = await params;
  setRequestLocale(locale);
  const lesson = getTranslateLesson(lessonId);
  if (!lesson) notFound();

  const words: LessonWord[] = lesson.words.flatMap((id) => {
    const n = vocabById.get(id);
    return n ? [{ id, article: n.article, word: n.word, plural: n.plural, pluralOnly: !!n.pluralOnly, translation: n.translations }] : [];
  });
  const lessonVerbs: LessonVerb[] = lesson.verbs.flatMap((id) => {
    const v = getVerb(id);
    return v ? [{ id, infinitive: v.infinitive, translation: v.translations, present: v.present, perfekt: perfektForms(v).er_sie_es }] : [];
  });
  const grammarTitles: Record<string, I18n3> = {};
  for (const g of lesson.grammar) {
    const l = getLesson(g.id);
    if (l) grammarTitles[g.id] = l.title;
  }

  // Only the verbs the lesson's answers use, so the page does not carry every form of every verb.
  const answerWords = new Set(lesson.passages.flatMap((p) => p.lines.flatMap((l) => l.de.flatMap((d) => dictationWords(d).map((w) => w.toLowerCase())))));
  const verbIds = new Set<string>(lesson.verbs);
  for (const w of answerWords) for (const id of allForms.get(w) ?? []) verbIds.add(id);
  const forms: Record<string, string[]> = {};
  for (const [form, ids] of allForms) {
    const keep = [...ids].filter((id) => verbIds.has(id));
    if (keep.length > 0) forms[form] = keep;
  }

  const next = nextTranslateLesson(lesson.id);
  return (
    <ClientMessages namespaces={["Grammar", "Review", "Speak", "Speech", "Translate", "Ui", "Vocabulary"]}>
      <TranslateLessonView
        lesson={lesson}
        words={words}
        verbs={lessonVerbs}
        grammarTitles={grammarTitles}
        forms={forms}
        next={next ? { id: next.id, title: next.title } : null}
      />
    </ClientMessages>
  );
}
