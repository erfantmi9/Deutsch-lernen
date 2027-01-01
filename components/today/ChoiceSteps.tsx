"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { ReviewCard } from "@/lib/reviewCards";
import { hashString, mulberry32 } from "@/lib/shuffle";
import { buildRound } from "@/lib/topicPractice";
import { recordActivity } from "@/stores/activityStore";
import { useQuizStore } from "@/stores/quizStore";
import { useSrsStore } from "@/stores/srsStore";
import type { Article, VocabEntry } from "@/types/vocab";
import GrammarExplainCard from "../GrammarExplainCard";
import ArticleQuestion, { ARTICLES } from "../questions/ArticleQuestion";
import WordQuestion from "../questions/WordQuestion";
import ResponsiveSheet from "../ui/ResponsiveSheet";
import StickyActionBar from "../ui/StickyActionBar";
import { useScrollIntoViewOnChange } from "../ui/useScrollIntoViewOnChange";

/* The two "pick one" questions of /today. Both stay mounted from question to question, so the bar keeps the focus. */

interface StepProps {
  nextLabel: string;
  /** Marks the question as answered; false when it already was (a double tap), and then nothing may be recorded. */
  onAnswer: (correct: boolean) => boolean;
  onNext: () => void;
}

/** 1, 2, 3… choose; Enter is the focused button's own. */
function useNumberKeys(enabled: boolean, count: number, choose: (index: number) => void) {
  const latest = useRef(choose);
  useEffect(() => {
    latest.current = choose;
  });
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const i = ["1", "2", "3", "4"].indexOf(e.key);
      if (i !== -1 && i < count) latest.current(i);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, count]);
}

/** After an answer the focus moves to Next, and the feedback comes into view if it is not. */
function useAfterAnswer(chosen: string | null) {
  const actionRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (chosen !== null) actionRef.current?.focus({ preventScroll: true });
  }, [chosen]);
  const feedbackRef = useScrollIntoViewOnChange<HTMLDivElement>(chosen, { enabled: chosen !== null, focus: false, block: "nearest" });
  return { actionRef, feedbackRef };
}

const Arrow = () => (
  <span aria-hidden="true" className="rtl:-scale-x-100">
    →
  </span>
);

export function ArticleStep({ word, nextLabel, onAnswer, onNext }: StepProps & { word: VocabEntry }) {
  const t = useTranslations("Arcade");
  const recordAnswer = useQuizStore((s) => s.recordAnswer);
  const [pick, setPick] = useState<{ id: string; article: Article } | null>(null);
  const [whyOpen, setWhyOpen] = useState(false);
  const chosen = pick?.id === word.id ? pick.article : null;
  const { actionRef, feedbackRef } = useAfterAnswer(chosen);

  const choose = (article: Article) => {
    if (!onAnswer(article === word.article)) return;
    setPick({ id: word.id, article });
    recordAnswer(word.id, article);
  };
  useNumberKeys(chosen === null, ARTICLES.length, (i) => choose(ARTICLES[i]));

  return (
    <>
      <ArticleQuestion
        word={word}
        answer={chosen && { chosen, correct: chosen === word.article }}
        onAnswer={choose}
        feedbackRef={feedbackRef}
      />
      <StickyActionBar
        ref={actionRef}
        label={
          <>
            {nextLabel} <Arrow />
          </>
        }
        disabled={chosen === null}
        onAction={onNext}
        status={chosen === null ? t("chooseArticle") : null}
        secondary={
          <button type="button" disabled={chosen === null} onClick={() => setWhyOpen(true)} aria-haspopup="dialog" className="btn btn-secondary shrink-0">
            {t("why")}
          </button>
        }
      />
      <ResponsiveSheet open={whyOpen} onClose={() => setWhyOpen(false)} title={t("explanationTitle")}>
        <GrammarExplainCard word={word} />
      </ResponsiveSheet>
    </>
  );
}

/** A missed word joins the review deck, like a missed noun in the arcade: there is no store of word answers. */
export function WordStep({
  card,
  pool,
  seed,
  nextLabel,
  onAnswer,
  onNext,
}: StepProps & {
  card: ReviewCard;
  /** Words of the same topic, for the wrong choices. */
  pool: readonly ReviewCard[];
  /** The same seed gives the same choices, so a reload does not reshuffle the question. */
  seed: string;
}) {
  const t = useTranslations("TopicPractice");
  const locale = useLocale();
  const tr = locale === "fa" ? "fa" : "en";
  const addCards = useSrsStore((s) => s.addCards);
  const [pick, setPick] = useState<{ id: string; option: string } | null>(null);
  const chosen = pick?.id === card.id ? pick.option : null;
  const { actionRef, feedbackRef } = useAfterAnswer(chosen);

  const options = useMemo(() => {
    const byId = new Map(pool.map((c) => [c.id, c]));
    const [question] = buildRound([card], pool, (c) => c.translations[tr], mulberry32(hashString(`${seed}:${card.id}`)), 1);
    return question.options.map((id) => byId.get(id)!);
  }, [card, pool, seed, tr]);

  const choose = (id: string) => {
    if (!onAnswer(id === card.id)) return;
    setPick({ id: card.id, option: id });
    if (id !== card.id) addCards([card.id]);
    recordActivity();
  };
  useNumberKeys(chosen === null, options.length, (i) => choose(options[i].id));

  return (
    <>
      <WordQuestion card={card} options={options} chosen={chosen} onChoose={choose} feedbackRef={feedbackRef} />
      <StickyActionBar
        ref={actionRef}
        label={
          <>
            {nextLabel} <Arrow />
          </>
        }
        disabled={chosen === null}
        onAction={onNext}
        status={chosen === null ? t("pick") : undefined}
        statusLive={false}
      />
    </>
  );
}
