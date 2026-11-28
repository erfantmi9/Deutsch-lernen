"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { highlightSegments } from "@/lib/grammarText";
import type { Locale } from "@/lib/grammarText";
import type { GlossaryEntry, GrammarExercise, GrammarLesson, Region } from "@/types/grammar";
import type { I18n3 } from "@/types/common";
import GrammarExerciseRunner from "./GrammarExerciseRunner";
import GrammarTable from "./GrammarTable";
import MiniMarkdown from "./MiniMarkdown";
import PageHeader from "./PageHeader";
import GrammarTopicIcon from "./illustrations/GrammarTopicIcon";

export interface LessonLink {
  id: string;
  title: I18n3;
}

function Example({ de, en, fa, highlight, note, locale }: GrammarLesson["examples"][number] & { locale: Locale }) {
  const translationLocale = locale === "de" ? "en" : locale;
  const translation = translationLocale === "fa" ? fa : en;
  return (
    <li className="space-y-1 rounded-2xl bg-surface-2 p-4">
      <p dir="ltr" lang="de" className="text-lg font-extrabold">
        {highlightSegments(de, highlight).map((seg, i) =>
          seg.highlight ? (
            <mark key={i} className="rounded-md bg-primary-soft px-1 text-primary">
              {seg.text}
            </mark>
          ) : (
            <span key={i}>{seg.text}</span>
          ),
        )}
      </p>
      <p lang={translationLocale} className="text-sm text-text-muted">
        {translation}
      </p>
      {note && (
        <div className="mt-2 flex gap-2 border-t border-border pt-2 text-sm">
          <span aria-hidden="true">💡</span>
          <MiniMarkdown source={note[locale]} className="min-w-0 flex-1" />
        </div>
      )}
    </li>
  );
}

/** Small drawn flag (emoji flags don't render on Windows). */
function RegionFlag({ region }: { region: Region | "DE" }) {
  if (region === "DE")
    return (
      <svg aria-hidden="true" viewBox="0 0 30 20" className="h-3.5 w-5 shrink-0 rounded-[3px]">
        <rect width="30" height="6.67" fill="#000" />
        <rect y="6.67" width="30" height="6.67" fill="#dd0000" />
        <rect y="13.33" width="30" height="6.67" fill="#ffce00" />
      </svg>
    );
  return (
    <svg aria-hidden="true" viewBox="0 0 30 20" className="h-3.5 w-5 shrink-0 rounded-[3px] ring-1 ring-border">
      <rect width="30" height="20" fill="#c8102e" />
      <rect y="6.67" width="30" height="6.67" fill="#fff" />
    </svg>
  );
}

/** One grammar lesson: sections with tables, examples, then the practice runner. */
export default function LessonView({
  lesson,
  exercises,
  glossary,
  prev,
  next,
}: {
  lesson: GrammarLesson;
  exercises: GrammarExercise[];
  glossary: GlossaryEntry[];
  prev: LessonLink | null;
  next: LessonLink | null;
}) {
  const t = useTranslations("Grammar");
  const locale = useLocale() as Locale;

  // Scroll the practice section into view (html scroll-padding keeps it clear of the sticky header) and move focus there,
  // so keyboard and screen-reader users land on it too.
  const jumpToPractice = () => {
    const el = document.getElementById("practice");
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    el.focus({ preventScroll: true });
  };

  return (
    <div className="space-y-8">
      <Link href="/grammar" className="btn-ghost">
        <span aria-hidden="true" className="me-1 rtl:-scale-x-100">←</span> {t("backToGrammar")}
      </Link>

      <PageHeader
        title={lesson.title[locale]}
        subtitle={lesson.summary[locale]}
        actions={
          <button type="button" className="btn btn-secondary" data-practice-jump onClick={jumpToPractice}>
            {t("jumpToPractice")} <span aria-hidden="true">↓</span>
          </button>
        }
        illustration={
          <div className="mx-auto w-20 sm:w-28">
            <GrammarTopicIcon topic={lesson.topic} size="100%" />
          </div>
        }
      />

      {lesson.sections.map((section, i) => (
        <section key={i} aria-labelledby={`${lesson.id}-s${i}`} className="card space-y-4 p-5 sm:p-6">
          <h2 id={`${lesson.id}-s${i}`} className="text-2xl font-extrabold">
            {section.heading[locale]}
          </h2>
          <MiniMarkdown source={section.body[locale]} />
          {section.table && (
            <GrammarTable table={section.table} glossary={glossary} locale={locale} caption={section.heading[locale]} />
          )}
        </section>
      ))}

      <section aria-labelledby={`${lesson.id}-examples`} className="card space-y-4 p-5 sm:p-6">
        <h2 id={`${lesson.id}-examples`} className="text-2xl font-extrabold">
          {t("examples")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {lesson.examples.map((ex) => (
            <Example key={ex.de} {...ex} locale={locale} />
          ))}
        </ul>
      </section>

      {lesson.exceptions && lesson.exceptions.length > 0 && (
        <section aria-labelledby={`${lesson.id}-exceptions`} className="card space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-warning-soft text-xl">
              ⚠️
            </span>
            <div>
              <h2 id={`${lesson.id}-exceptions`} className="text-2xl font-extrabold">
                {t("exceptions")}
              </h2>
              <p className="text-sm text-text-muted">{t("exceptionsIntro")}</p>
            </div>
          </div>
          <ol className="space-y-3">
            {lesson.exceptions.map((ex, i) => (
              <li key={i} className="space-y-2 rounded-2xl border-s-4 border-warning bg-warning-soft/50 p-4">
                <h3 className="font-extrabold">{ex.title[locale]}</h3>
                <MiniMarkdown source={ex.body[locale]} className="text-sm" />
                {ex.wrong && ex.right && (
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    <p className="flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-danger">
                      <span aria-hidden="true">✗</span>
                      <span className="sr-only">{t("wrongForm")}: </span>
                      <bdi dir="ltr" lang="de" className="font-semibold line-through decoration-2">
                        {ex.wrong}
                      </bdi>
                    </p>
                    <p className="flex items-start gap-2 rounded-xl bg-success-soft px-3 py-2 text-success">
                      <span aria-hidden="true">✓</span>
                      <span className="sr-only">{t("rightForm")}: </span>
                      <bdi dir="ltr" lang="de" className="font-extrabold">
                        {ex.right}
                      </bdi>
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {lesson.regional && lesson.regional.length > 0 && (
        <section aria-labelledby={`${lesson.id}-regional`} className="card space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex shrink-0 gap-1">
              <RegionFlag region="DE" />
              <RegionFlag region="AT" />
            </span>
            <div>
              <h2 id={`${lesson.id}-regional`} className="text-2xl font-extrabold">
                {t("regional")}
              </h2>
              <p className="text-sm text-text-muted">{t("regionalIntro")}</p>
            </div>
          </div>
          <ul className="space-y-3">
            {lesson.regional.map((note, i) => (
              <li key={i} className="space-y-3 rounded-2xl bg-surface-2 p-4">
                <h3 className="flex flex-wrap items-center gap-2 font-extrabold">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 text-xs font-bold text-text-muted">
                    <RegionFlag region={note.region} />
                    {t(`regions.${note.region}`)}
                  </span>
                  <span>{note.title[locale]}</span>
                </h3>
                <MiniMarkdown source={note.body[locale]} className="text-sm" />
                {note.pairs && (
                  <table className="w-full border-separate border-spacing-y-1 text-sm">
                    <caption className="sr-only">{note.title[locale]}</caption>
                    <thead>
                      <tr className="eyebrow">
                        <th scope="col" className="w-1/2 px-3 py-1 text-start font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            <RegionFlag region="DE" /> {t("regions.DE")}
                          </span>
                        </th>
                        <th scope="col" className="w-1/2 px-3 py-1 text-start font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            <RegionFlag region={note.region} /> {t(`regions.${note.region}`)}
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {note.pairs.map((pair, j) => (
                        <tr key={j}>
                          <td className="rounded-s-xl bg-surface px-3 py-2">
                            <bdi dir="ltr" lang="de-DE">
                              {pair.germany}
                            </bdi>
                          </td>
                          <td className="rounded-e-xl bg-surface px-3 py-2 font-extrabold">
                            <bdi dir="ltr" lang={`de-${note.region}`}>
                              {pair.regional}
                            </bdi>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {lesson.topic === "word-order" && (
        <Link href="/sentences" className="card flex items-center justify-between gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
          <span className="font-extrabold">{t("toSentences")}</span>
          <span aria-hidden="true" className="text-2xl rtl:-scale-x-100">→</span>
        </Link>
      )}

      <section id="practice" tabIndex={-1} aria-labelledby={`${lesson.id}-practice`} className="scroll-target space-y-4">
        <div>
          <h2 id={`${lesson.id}-practice`} className="text-2xl font-extrabold">
            {t("practiceTitle")}
          </h2>
          <p className="text-sm text-text-muted">{t("practiceIntro")}</p>
        </div>
        <GrammarExerciseRunner lessonId={lesson.id} exercises={exercises} />
      </section>

      <nav aria-label={t("lessonsList")} className="flex flex-wrap items-center justify-between gap-3">
        {prev ? (
          <Link href={`/grammar/${prev.id}`} className="btn btn-secondary">
            <span aria-hidden="true" className="rtl:-scale-x-100">←</span> {t("prevLesson")}: {prev.title[locale]}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={`/grammar/${next.id}`} className="btn btn-secondary">
            {t("nextLesson")}: {next.title[locale]} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
          </Link>
        )}
      </nav>
    </div>
  );
}
