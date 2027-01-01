"use client";

import type { Ref } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { ReviewCard } from "@/lib/reviewCards";
import SpeakButton from "../SpeakButton";
import FeedbackRegion from "../ui/FeedbackRegion";
import { GermanWord } from "../vocab/WordRow";

/** "What does this word mean?" with up to four choices, and the feedback. Shared by topic practice and /today. */
export default function WordQuestion({
  card,
  options,
  chosen,
  onChoose,
  feedbackRef,
}: {
  card: ReviewCard;
  /** The offered cards in display order, `card` among them. */
  options: readonly ReviewCard[];
  /** Card id of the chosen meaning; null until then. */
  chosen: string | null;
  onChoose: (cardId: string) => void;
  feedbackRef?: Ref<HTMLDivElement>;
}) {
  const t = useTranslations("TopicPractice");
  const tv = useTranslations("Vocabulary");
  const locale = useLocale();
  const tr = locale === "fa" ? "fa" : "en";
  const meaning = (c: ReviewCard) => c.translations[tr];

  const result = (optionId: string): "correct" | "wrong" | "dim" | undefined => {
    if (chosen === null) return undefined;
    if (optionId === card.id) return "correct";
    if (optionId === chosen) return "wrong";
    return "dim";
  };
  const OPTION_TONE = {
    correct: "border-success bg-success-soft text-success",
    wrong: "border-danger bg-danger-soft text-danger",
    dim: "opacity-50",
  } as const;

  return (
    <>
      <section aria-labelledby="practice-prompt" className="card-hero flex flex-col items-center gap-3 p-6 text-center sm:p-8">
        <p id="practice-prompt" className="eyebrow">
          {t("prompt")}
        </p>
        <div className="flex flex-col items-center gap-1">
          <GermanWord card={card} className="text-3xl sm:text-4xl" />
          {card.pluralOnly && <span className="text-sm font-bold text-text-muted">{tv("pluralOnly")}</span>}
        </div>
        <SpeakButton text={card.front} />
      </section>

      <div role="group" aria-labelledby="practice-prompt" className="grid gap-2 sm:grid-cols-2">
        {options.map((o, i) => {
          const r = result(o.id);
          return (
            <button
              key={o.id}
              type="button"
              data-option=""
              data-result={r}
              disabled={chosen !== null}
              onClick={() => onChoose(o.id)}
              className={
                "flex min-h-14 items-center gap-3 rounded-3xl border-2 bg-surface px-4 py-3 text-start font-bold shadow-soft transition disabled:cursor-default " +
                (r ? OPTION_TONE[r] : "border-border hover:-translate-y-0.5 hover:border-primary")
              }
            >
              <span aria-hidden="true" className="hidden size-7 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-sm text-text-muted sm:flex">
                {i + 1}
              </span>
              <span lang={tr}>{meaning(o)}</span>
            </button>
          );
        })}
      </div>

      <FeedbackRegion ref={feedbackRef} size="sm">
        {chosen !== null &&
          (chosen === card.id ? (
            <p className="feedback-success font-bold">{t("correct")}</p>
          ) : (
            <p className="feedback-error font-bold">{t("wrong", { answer: meaning(card) })}</p>
          ))}
      </FeedbackRegion>
    </>
  );
}
