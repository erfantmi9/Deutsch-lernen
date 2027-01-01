"use client";

import type { Ref } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Article, VocabEntry } from "@/types/vocab";
import type { Locale } from "@/i18n/routing";
import Mascot from "../illustrations/Mascot";
import NounIcon from "../illustrations/NounIcon";
import FeedbackRegion from "../ui/FeedbackRegion";

export const ARTICLES: readonly Article[] = ["der", "die", "das"];

// Full static class strings so Tailwind's JIT can see them.
const CANDY: Record<Article, string> = {
  der: "candy candy-der",
  die: "candy candy-die",
  das: "candy candy-das",
};

/** der, die or das for one noun: the word card, the three buttons and the feedback. Shared by the arcade and /today. */
export default function ArticleQuestion({
  word,
  answer,
  onAnswer,
  feedbackRef,
}: {
  word: VocabEntry;
  /** null until the learner has chosen. */
  answer: { chosen: Article; correct: boolean } | null;
  onAnswer: (article: Article) => void;
  feedbackRef?: Ref<HTMLDivElement>;
}) {
  const t = useTranslations("Arcade");
  const tArticle = useTranslations("Articles");
  const locale = useLocale() as Locale;
  const tr = locale === "de" ? "en" : locale;
  const answered = answer !== null;
  const correct = answered && answer.correct;
  const wrong = answered && !answer.correct;

  return (
    <>
      {/* Word card */}
      <div
        className={
          "card-hero flex flex-col items-center p-4 text-center sm:p-8 short:p-3 " +
          (correct ? "motion-safe:animate-pop " : "") +
          (wrong ? "motion-safe:animate-shake " : "")
        }
      >
        <div className="short:hidden">
          <NounIcon id={word.id} category={word.category} size={80} />
        </div>
        <p className="mb-1 mt-2 text-sm font-semibold text-text-muted">{t("prompt")}</p>
        <p lang="de" dir="ltr" className="text-4xl font-extrabold tracking-tight sm:text-5xl">
          {answered && <span className="text-primary">{word.article} </span>}
          {word.word}
        </p>
        <p className="mt-2 text-sm text-text-muted">
          {t("plural")}: <bdi dir="ltr" lang="de">{word.plural}</bdi> · <span>{word.translations[tr]}</span>
        </p>
      </div>

      {/* Article buttons: in the page flow (thumb zone), NOT in the sticky bar. */}
      <div role="group" aria-label={t("prompt")} className="grid grid-cols-3 gap-3">
        {ARTICLES.map((a, i) => {
          const isCorrect = answered && a === word.article;
          const isChosenWrong = wrong && a === answer.chosen;
          return (
            <button
              key={a}
              type="button"
              disabled={answered}
              onClick={() => onAnswer(a)}
              aria-label={`${tArticle(a)} (${i + 1})`}
              data-result={isCorrect ? "correct" : isChosenWrong ? "wrong" : answered ? "dim" : undefined}
              className={CANDY[a] + " short:min-h-12 short:py-2" + (isCorrect ? " motion-safe:animate-pop" : "")}
            >
              <span aria-hidden="true" className="candy-key">
                {i + 1}
              </span>
              <bdi dir="ltr">{tArticle(a)}</bdi>
              {/* Absolute, so the marker never wraps the label onto a second line (which made the buttons jump taller). */}
              {(isCorrect || isChosenWrong) && (
                <span aria-hidden="true" className="absolute end-2 top-1 text-sm font-bold sm:end-3 sm:top-2 sm:text-base">
                  {isCorrect ? "✓" : "✗"}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Feedback directly under the question; live region always mounted, height reserved. */}
      <FeedbackRegion size="sm" ref={feedbackRef}>
        {!answered && (
          <div className="flex justify-center">
            <Mascot mood="thinking" size={56} className="motion-safe:animate-float" />
          </div>
        )}
        {correct && (
          <div className="feedback-success flex items-center gap-3">
            <Mascot mood="cheering" size={48} className="shrink-0 motion-safe:animate-bounce-soft" />
            <p className="text-lg font-extrabold">✓ {t("correct")}</p>
          </div>
        )}
        {wrong && (
          <div className="feedback-error flex items-center gap-3">
            <Mascot mood="oops" size={48} className="shrink-0" />
            <p className="font-bold">
              ✗ {t("wrong")}{" "}
              <bdi dir="ltr" lang="de" className="font-extrabold text-text">
                {word.article} {word.word}
              </bdi>
            </p>
          </div>
        )}
      </FeedbackRegion>
    </>
  );
}
