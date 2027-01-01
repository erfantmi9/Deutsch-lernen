"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { checkGrammarAnswer } from "@/lib/grammarLogic";
import type { GrammarCheck } from "@/lib/grammarLogic";
import { fillGap, splitAtGap } from "@/lib/grammarText";
import type { Locale } from "@/lib/grammarText";
import type { GrammarExercise } from "@/types/grammar";
import Mascot from "../illustrations/Mascot";
import SpecialCharBar from "../SpecialCharBar";
import FeedbackRegion from "../ui/FeedbackRegion";
import ResponsiveSheet from "../ui/ResponsiveSheet";
import StickyActionBar from "../ui/StickyActionBar";
import { useScrollIntoViewOnChange } from "../ui/useScrollIntoViewOnChange";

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
 * One grammar exercise: the question card, the answer field or the choices, the in-flow row with the button, the
 * feedback. Shared by the lesson practice and /today. Keep it mounted from exercise to exercise (onNext must bring the
 * next one), so the keyboard and the focus stay.
 */
export default function GrammarQuestion({
  exercise,
  isLast,
  focusOnMount = false,
  onAnswer,
  onNext,
}: {
  exercise: GrammarExercise;
  /** The button after the answer says "finish" instead of "next". */
  isLast: boolean;
  /** Focus the text field of the first exercise too: only when the learner has already started. */
  focusOnMount?: boolean;
  /** Called once per exercise. */
  onAnswer: (correct: boolean) => void;
  onNext: () => void;
}) {
  const t = useTranslations("Grammar");
  const locale = useLocale() as Locale;
  const inputId = useId();
  const [input, setInput] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  // Synchronous "this question is answered" flag: a same-tick double click / double Enter can neither record two
  // answers nor skip an unanswered question (state updates are async, a ref is not).
  const answeredRef = useRef(false);
  const engaged = useRef(focusOnMount);
  const typed = exercise.type !== "choice";

  // Focus the text field for every new typed question once the learner has started (a focus on page load would pop
  // the keyboard on Android before they have even read the question).
  useEffect(() => {
    if (typed && !result && engaged.current) inputRef.current?.focus({ preventScroll: true });
  }, [typed, result, exercise]);

  // After an answer focus is parked on the persistent action button, never dropped. For a typed answer this also
  // blurs the input, which closes the on-screen keyboard, so the feedback below comes into view.
  useEffect(() => {
    if (result) actionRef.current?.focus({ preventScroll: true });
  }, [result]);

  // After answering: if the feedback is not fully on screen (small phones), scroll the minimum that shows it.
  const qaRef = useScrollIntoViewOnChange<HTMLDivElement>(result, { enabled: result !== null, focus: false, block: "nearest" });

  const submit = (value: string) => {
    if (answeredRef.current) return;
    answeredRef.current = true;
    engaged.current = true;
    const check = checkGrammarAnswer(exercise, value);
    const correct = check === "correct";
    setResult({ check, correct, given: value });
    onAnswer(correct);
  };

  const next = () => {
    if (!answeredRef.current) return; // nothing answered yet: Next is inert
    answeredRef.current = false;
    setDetailsOpen(false);
    setInput("");
    setResult(null);
    onNext();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (result) next();
    else if (input.trim().length > 0) submit(input);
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

  const tone = result ? (result.correct ? "success" : "danger") : null;
  const canSubmit = input.trim().length > 0;
  const advanceLabel = (
    <>
      {isLast ? t("finish") : t("next")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
    </>
  );

  return (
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
                    onClick={() => submit(opt)}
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
          onAction={() => (result ? next() : submit(input))}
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
  );
}
