"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useGrammarStore } from "@/stores/grammarStore";
import { buildPracticeQueue, lessonProgress } from "@/lib/grammarLogic";
import type { GrammarExercise } from "@/types/grammar";
import Mascot from "./illustrations/Mascot";
import GrammarQuestion from "./questions/GrammarQuestion";
import { useScrollIntoViewOnChange } from "./ui/useScrollIntoViewOnChange";

/**
 * Grammar practice on its own page (/grammar/[lessonId]/practice), in focus mode: no site header, no bottom nav.
 *
 * Layout, top to bottom: close + title + progress, question card, answer field, ONE in-flow row with ä ö ü ß and the
 * Check / Next button, then the feedback (height reserved). Nothing is fixed to the screen edge, so nothing has to
 * follow the on-screen keyboard, and nothing changes size while it is open: the question, the field and the button
 * all sit in the top ~350px, above a phone keyboard. Enter checks and goes on, too.
 */
export default function GrammarExerciseRunner({
  lessonId,
  lessonTitle,
  exercises,
}: {
  lessonId: string;
  lessonTitle: string;
  exercises: readonly GrammarExercise[];
}) {
  const t = useTranslations("Grammar");
  const titleId = useId();

  const streak = useGrammarStore((s) => s.streak);
  const bestStreak = useGrammarStore((s) => s.bestStreak);
  const results = useGrammarStore((s) => s.results);
  const completed = useGrammarStore((s) => s.completedLessonIds.includes(lessonId));
  const recordResult = useGrammarStore((s) => s.recordResult);

  const exerciseIds = exercises.map((e) => e.id);

  const [ready, setReady] = useState(false);
  const [queue, setQueue] = useState<GrammarExercise[]>([]);
  const [index, setIndex] = useState(0);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [answered, setAnswered] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // "Practise again" starts a round for a learner who is already at it: its first text field takes the focus.
  const engaged = useRef(false);

  const startSession = useCallback(() => {
    const { results: r, wrongIds } = useGrammarStore.getState();
    setQueue(buildPracticeQueue(exercises, { results: r, wrongIds }));
    setIndex(0);
    setSessionCorrect(0);
    setAnswered(false);
  }, [exercises]);

  // Persisted progress loads on the client only, after mount.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(useGrammarStore.persist.rehydrate()).then(() => {
      if (cancelled) return;
      startSession();
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [startSession]);

  const exercise = queue[index] ?? null;
  const summary = ready && !exercise;

  // End of session: focus the summary heading.
  const summaryRef = useScrollIntoViewOnChange<HTMLDivElement>(summary, { enabled: summary, focus: false, block: "start" });
  useEffect(() => {
    if (summary) headingRef.current?.focus({ preventScroll: true });
  }, [summary]);

  const onAnswer = (correct: boolean) => {
    if (!exercise) return;
    setAnswered(true);
    if (correct) setSessionCorrect((n) => n + 1);
    recordResult(lessonId, exercise.id, correct, exerciseIds);
  };

  const next = () => {
    setAnswered(false);
    setIndex((i) => i + 1);
  };

  const lessonHref = `/grammar/${lessonId}`;
  const total = queue.length;
  const done = summary ? total : index + (answered ? 1 : 0);

  // Close + title + progress. Not sticky: the page is short, nothing scrolls under it.
  const topBar = (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3">
        <Link
          href={lessonHref}
          aria-label={t("closePractice", { lesson: lessonTitle })}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-xl text-text-muted shadow-soft hover:text-text"
        >
          <span aria-hidden="true">✕</span>
        </Link>
        <h1 id={titleId} className="min-w-0 flex-1 truncate text-lg font-extrabold">
          {lessonTitle}
        </h1>
        {ready && !summary && (
          <dl className="flex shrink-0 items-baseline gap-3 text-sm">
            <div className="flex items-baseline gap-1">
              <dt className="sr-only">{t("question")}</dt>
              <dd dir="ltr" className="font-extrabold tabular-nums">{`${index + 1} / ${total}`}</dd>
            </div>
            <div className="flex items-baseline gap-1">
              <dt>
                <span aria-hidden="true">🔥</span>
                <span className="sr-only">{t("streak")}</span>
              </dt>
              <dd className="font-extrabold tabular-nums">{streak}</dd>
            </div>
          </dl>
        )}
      </div>
      <div
        role="progressbar"
        aria-labelledby={titleId}
        aria-valuemin={0}
        aria-valuemax={total || 1}
        aria-valuenow={done}
        className="h-2 overflow-hidden rounded-full bg-surface-2"
      >
        <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: total ? `${(done / total) * 100}%` : "0%" }} />
      </div>
    </div>
  );

  if (!ready) {
    return (
      <div className="space-y-4">
        {topBar}
        <div role="status" className="py-12 text-center text-text-muted">
          {t("loading")}
        </div>
      </div>
    );
  }

  // ---- summary ----
  if (!exercise) {
    const good = total > 0 && sessionCorrect / total >= 0.8;
    const progress = lessonProgress(exerciseIds, results);
    return (
      <div className="space-y-4">
        {topBar}
        <div ref={summaryRef} className="card-hero space-y-4 p-6 text-center">
          <Mascot mood={good ? "celebrating" : "studying"} size={110} className="mx-auto" />
          <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold outline-none">
            {t("summaryTitle")}
          </h2>
          <p className="text-lg">{t("summaryScore", { correct: sessionCorrect, total })}</p>
          <p className="text-sm text-text-muted">{t("exercisesSolved", { solved: progress.solved, total: progress.total })}</p>
          <p className="text-sm text-text-muted">
            {t("best")}: <span className="font-extrabold tabular-nums">{bestStreak}</span>
          </p>
          {completed && <p className="feedback-success mx-auto max-w-sm font-bold">✓ {t("lessonCompleted")}</p>}
        </div>
        <div data-action-row className="grid grid-cols-2 gap-3">
          <Link href={lessonHref} className="btn btn-secondary">
            {t("backToLesson")}
          </Link>
          <button
            data-action-button
            type="button"
            onClick={() => {
              engaged.current = true;
              startSession();
            }}
            className="btn btn-primary"
          >
            {t("practiceAgain")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {topBar}

      <GrammarQuestion
        exercise={exercise}
        isLast={index === queue.length - 1}
        focusOnMount={engaged.current}
        onAnswer={onAnswer}
        onNext={next}
      />
    </div>
  );
}
