"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useGrammarStore } from "@/stores/grammarStore";
import { buildPracticeQueue, checkGrammarAnswer, lessonProgress } from "@/lib/grammarLogic";
import type { GrammarCheck } from "@/lib/grammarLogic";
import { fillGap, splitAtGap } from "@/lib/grammarText";
import type { Locale } from "@/lib/grammarText";
import type { GrammarExercise } from "@/types/grammar";
import Mascot from "./illustrations/Mascot";
import SpecialCharBar from "./SpecialCharBar";
import FeedbackRegion from "./ui/FeedbackRegion";
import ResponsiveSheet from "./ui/ResponsiveSheet";
import StickyActionBar from "./ui/StickyActionBar";
import { useScrollIntoViewOnChange } from "./ui/useScrollIntoViewOnChange";

interface Result {
  check: GrammarCheck;
  correct: boolean;
  given: string;
}

/** The exercise sentence with a visible gap that is filled in after answering. */
function GapSentence({ sentence, filled, tone }: { sentence: string; filled: string | null; tone: "success" | "danger" | null }) {
  const { before, after } = splitAtGap(sentence);
  return (
    <p dir="ltr" lang="de" className="text-2xl font-extrabold leading-relaxed sm:text-3xl">
      {before}
      <span
        className={
          "mx-1 inline-block min-w-[4.5rem] border-b-4 px-2 text-center " +
          (tone === "success" ? "border-success text-success" : tone === "danger" ? "border-danger text-danger" : "border-primary text-primary")
        }
      >
        {filled ?? " "}
      </span>
      {after}
    </p>
  );
}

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
  const locale = useLocale() as Locale;
  const inputId = useId();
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
  const [input, setInput] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Synchronous "this question is answered" flag: a same-tick double click / double Enter can neither record two
  // answers nor skip an unanswered question (state updates are async, a ref is not).
  const answeredRef = useRef(false);
  const engaged = useRef(false);

  const startSession = useCallback(() => {
    const { results: r, wrongIds } = useGrammarStore.getState();
    setQueue(buildPracticeQueue(exercises, { results: r, wrongIds }));
    setIndex(0);
    setSessionCorrect(0);
    setInput("");
    setResult(null);
    answeredRef.current = false;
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
  const typed = exercise !== null && exercise.type !== "choice";

  // Focus the text field for every new typed question once the learner has started (a focus on page load would pop
  // the keyboard on Android before they have even read the question).
  useEffect(() => {
    if (typed && !result && engaged.current) inputRef.current?.focus({ preventScroll: true });
  }, [typed, result, index]);

  // After an answer focus is parked on the persistent action button, never dropped. For a typed answer this also
  // blurs the input, which closes the on-screen keyboard, so the feedback below comes into view.
  useEffect(() => {
    if (result) actionRef.current?.focus({ preventScroll: true });
  }, [result]);

  // After answering: if the feedback is not fully on screen (small phones), scroll the minimum that shows it.
  const qaRef = useScrollIntoViewOnChange<HTMLDivElement>(result, { enabled: result !== null, focus: false, block: "nearest" });

  // End of session: focus the summary heading.
  const summaryRef = useScrollIntoViewOnChange<HTMLDivElement>(summary, { enabled: summary, focus: false, block: "start" });
  useEffect(() => {
    if (summary) headingRef.current?.focus({ preventScroll: true });
  }, [summary]);

  const answer = (value: string) => {
    if (!exercise || answeredRef.current) return;
    answeredRef.current = true;
    engaged.current = true;
    const check = checkGrammarAnswer(exercise, value);
    const correct = check === "correct";
    setResult({ check, correct, given: value });
    if (correct) setSessionCorrect((n) => n + 1);
    recordResult(lessonId, exercise.id, correct, exerciseIds);
  };

  const next = () => {
    if (!answeredRef.current) return; // nothing answered yet: Next is inert
    answeredRef.current = false;
    setDetailsOpen(false);
    setIndex((i) => i + 1);
    setInput("");
    setResult(null);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (result) next();
    else if (input.trim().length > 0) answer(input);
  };

  const insertChar = (ch: string) => {
    const el = inputRef.current;
    if (!el) {
      setInput((v) => v + ch);
      return;
    }
    const start = el.selectionStart ?? input.length;
    const end = el.selectionEnd ?? start;
    setInput(input.slice(0, start) + ch + input.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + 1, start + 1);
    });
  };

  const lessonHref = `/grammar/${lessonId}`;
  const total = queue.length;
  const done = summary ? total : index + (result ? 1 : 0);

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
            ref={actionRef}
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

  const isLast = index === queue.length - 1;
  const tone = result ? (result.correct ? "success" : "danger") : null;
  const canSubmit = input.trim().length > 0;
  const advanceLabel = (
    <>
      {isLast ? t("finish") : t("next")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
    </>
  );

  return (
    <div className="space-y-3">
      {topBar}

      <section aria-label={t("practiceTitle")}>
        <div ref={qaRef} className="space-y-3">
          <form onSubmit={onSubmit} className="space-y-3" noValidate>
            <div className="card-hero space-y-2 px-4 py-3 sm:p-6">
              <p className="eyebrow">{t(`types.${exercise.type}`)}</p>
              <p className="font-bold">{exercise.prompt[locale]}</p>
              <GapSentence sentence={exercise.sentenceDe} filled={result ? exercise.answer : null} tone={tone} />
            </div>

            {exercise.type === "choice" && exercise.options && (
              <div role="group" aria-label={t("chooseAnswer")} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {exercise.options.map((opt) => {
                  const isAnswer = result !== null && checkGrammarAnswer(exercise, opt) === "correct";
                  const isWrongPick = result !== null && !result.correct && opt === result.given;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={result !== null}
                      onClick={() => answer(opt)}
                      className={
                        "pill relative min-h-14 justify-center text-lg text-text disabled:cursor-default " +
                        (isAnswer
                          ? "border-success bg-success-soft text-success disabled:opacity-100"
                          : isWrongPick
                            ? "border-danger bg-danger-soft text-danger disabled:opacity-100"
                            : "disabled:opacity-60")
                      }
                    >
                      <bdi dir="ltr" lang="de">
                        {opt}
                      </bdi>
                      {/* Absolute so the marker never changes the button's height or wraps the label. */}
                      {(isAnswer || isWrongPick) && (
                        <span aria-hidden="true" className="absolute end-3 top-1/2 -translate-y-1/2">
                          {isAnswer ? "✓" : "✗"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {typed && (
              <div>
                <label htmlFor={inputId} className="sr-only">
                  {t("typeAnswer")}
                </label>
                <input
                  id={inputId}
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  // readOnly (not disabled) once answered: the value stays visible and nothing flickers while focus
                  // moves to the action button.
                  readOnly={result !== null}
                  aria-readonly={result !== null}
                  placeholder={t("typeAnswer")}
                  dir="ltr"
                  lang="de"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint={result ? "next" : "done"}
                  className="w-full rounded-full border-2 border-border bg-surface px-6 py-3 text-xl text-text shadow-soft outline-none placeholder:text-base placeholder:text-text-muted focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/30 read-only:bg-surface-2"
                />
              </div>
            )}
          </form>

          {/* ä ö ü ß and the button share one row right under the field: reachable with the keyboard open. */}
          <StickyActionBar
            inline
            ref={actionRef}
            label={result || !typed ? advanceLabel : t("check")}
            disabled={result ? false : typed ? !canSubmit : true}
            onAction={() => (result ? next() : answer(input))}
            status={result ? null : typed ? (canSubmit ? null : t("missingAnswer")) : t("missingChoice")}
            toolbar={typed ? <SpecialCharBar compact disabled={result !== null} onInsert={insertChar} /> : null}
          />

          {/* Feedback: short verdict + the filled sentence. The full explanation lives behind "Details" (sheet). Live
              region always mounted, height reserved, so answering moves nothing. */}
          <FeedbackRegion size="lg">
            {result && (
              <div className={"space-y-2 " + (result.correct ? "feedback-success" : "feedback-error")}>
                <div className="flex items-center gap-3">
                  <Mascot
                    mood={result.correct ? "cheering" : "oops"}
                    size={48}
                    className={"shrink-0 " + (result.correct ? "motion-safe:animate-bounce-soft" : "")}
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-bold">{result.correct ? `✓ ${t("correct")}` : `✗ ${t("wrong")}`}</p>
                    <p>
                      <bdi dir="ltr" lang="de" className="font-extrabold text-text">
                        {fillGap(exercise.sentenceDe, exercise.answer)}
                      </bdi>
                    </p>
                  </div>
                  <button type="button" onClick={() => setDetailsOpen(true)} aria-haspopup="dialog" className="btn btn-secondary shrink-0 self-start px-4 py-2 text-sm">
                    {t("details")}
                  </button>
                </div>
                {result.check === "umlaut" && <p className="feedback-hint">⚠ {t("umlautHint")}</p>}
              </div>
            )}
          </FeedbackRegion>
        </div>

        <ResponsiveSheet open={detailsOpen} onClose={() => setDetailsOpen(false)} title={t("details")}>
          {result && (
            <div className="space-y-3">
              <p className="text-xl font-extrabold">
                <bdi dir="ltr" lang="de">
                  {fillGap(exercise.sentenceDe, exercise.answer)}
                </bdi>
              </p>
              <p className="leading-relaxed">{exercise.explanation[locale]}</p>
            </div>
          )}
        </ResponsiveSheet>
      </section>
    </div>
  );
}
