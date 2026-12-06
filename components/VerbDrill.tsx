"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import type { FormEvent } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useVerbStore } from "@/stores/verbStore";
import {
  checkAnswer,
  checkPerfekt,
  checkPerfektSentence,
  perfektBlanks,
  pickQuestion,
  presentAnswers,
  PRONOUN,
  sentenceBlank,
  SESSION_LENGTH,
} from "@/lib/verbDrill";
import type { DrillMode, DrillQuestion } from "@/lib/verbDrill";
import { perfektForms } from "@/lib/verbs";
import type { VerbEntry } from "@/types/verb";
import Mascot from "./illustrations/Mascot";
import SpecialCharBar from "./SpecialCharBar";
import ConfirmDialog from "./ui/ConfirmDialog";
import FeedbackRegion from "./ui/FeedbackRegion";
import StickyActionBar from "./ui/StickyActionBar";
import { useScrollIntoViewOnChange } from "./ui/useScrollIntoViewOnChange";

const MODES: readonly DrillMode[] = ["present", "perfekt", "mixed"];

/** Font size that keeps "er/sie/es · sich entschuldigen" on one line at 375px (measured: about 23 / 28 / 34 characters). */
const promptSize = (text: string) => (text.length <= 22 ? "text-3xl" : text.length <= 27 ? "text-2xl" : "text-xl");

interface Result {
  correct: boolean;
  umlautHint: boolean;
  auxWrong: boolean;
  /** Perfekt sentence: the first word (the form of haben/sein) is wrong; the participle is wrong. */
  auxFormWrong?: boolean;
  participleWrong?: boolean;
  expected: string;
}

/**
 * Verb drill on its own page (/verbs/practice) in focus mode, like grammar and numbers practice: close + round progress, the
 * question, haben / sein (Perfekt), the answer field, then ONE in-flow row with ä ö ü ß and Check / Next, the
 * reserved feedback, and the settings (mode, reset) last. Nothing is fixed to the screen edge, so the on-screen
 * keyboard has nothing to push around and nothing moves while typing.
 */
export default function VerbDrill({
  pool,
  exitHref,
  exitLabel,
  title,
  sentences = false,
  roundLength = SESSION_LENGTH,
  fixedMode,
  onRoundEnd,
  summaryExtra,
  feedbackExtra,
}: {
  pool: readonly VerbEntry[];
  exitHref: string;
  /** The summary's way out (to exitHref); default "Back to the verbs". */
  exitLabel?: string;
  title?: string;
  /** Pack practice: also ask the verb's example sentence with the verb left out (see pickQuestion). */
  sentences?: boolean;
  /** Questions in a round (default SESSION_LENGTH). */
  roundLength?: number;
  /** Always this mode, without the mode switch (Perfekt packs); the saved mode is left as it is. */
  fixedMode?: DrillMode;
  /** Called once when a round over the whole pool ends (not a round over the misses), with its correct answers. */
  onRoundEnd?: (correct: number) => void;
  /** Extra content at the top of the summary, e.g. "pack complete" and a link to the next pack. */
  summaryExtra?: (correct: number) => ReactNode;
  /** Extra content under the answer's feedback, e.g. the verb's progress on the review list. */
  feedbackExtra?: (verb: VerbEntry, correct: boolean) => ReactNode;
}) {
  const t = useTranslations("Verbs");
  const locale = useLocale() as "en" | "fa" | "de";

  const streak = useVerbStore((s) => s.streak);
  const bestStreak = useVerbStore((s) => s.bestStreak);
  const savedMode = useVerbStore((s) => s.mode);
  const mode = fixedMode ?? savedMode;
  const setMode = useVerbStore((s) => s.setMode);
  const recordResult = useVerbStore((s) => s.recordResult);
  const reset = useVerbStore((s) => s.reset);

  const [ready, setReady] = useState(false);
  const [question, setQuestion] = useState<DrillQuestion | null>(null);
  const [input, setInput] = useState("");
  const [aux, setAux] = useState<"haben" | "sein" | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  // The round: SESSION_LENGTH questions, then a summary. "Practise these again" narrows the pool to the round's misses.
  const [answered, setAnswered] = useState(0);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [missed, setMissed] = useState<VerbEntry[]>([]);
  const [finished, setFinished] = useState(false);
  const roundPool = useRef<readonly VerbEntry[] | null>(null);
  const [missesRound, setMissesRound] = useState(false);
  const summaryHeadingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  // Result appears under the question; on a small phone scroll the minimum that shows it.
  const feedbackRef = useScrollIntoViewOnChange<HTMLDivElement>(result, { enabled: result !== null, focus: false, block: "nearest" });

  const newQuestion = useCallback(
    (m: DrillMode, lastVerbId: string | null) => {
      const { wrongVerbIds } = useVerbStore.getState();
      setQuestion(pickQuestion(roundPool.current ?? pool, m, wrongVerbIds, lastVerbId, Math.random, { sentences }));
      setInput("");
      setAux(null);
      setResult(null);
    },
    [pool, sentences],
  );

  /** A new round: over the whole pool (null), or over just these verbs (the misses of the last round). */
  const startRound = (only: readonly VerbEntry[] | null) => {
    roundPool.current = only;
    setMissesRound(only !== null);
    setAnswered(0);
    setSessionCorrect(0);
    setMissed([]);
    setFinished(false);
    newQuestion(mode, null);
  };

  // Hydration guard: persisted state loads on the client only, after mount.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(useVerbStore.persist.rehydrate()).then(() => {
      if (cancelled) return;
      newQuestion(fixedMode ?? useVerbStore.getState().mode, null);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [newQuestion]);

  // Focus: input for every new question; the persistent action button once answered (so focus never drops).
  useEffect(() => {
    if (finished) {
      summaryHeadingRef.current?.focus();
      return;
    }
    if (!question) return;
    if (result) actionRef.current?.focus({ preventScroll: true });
    else inputRef.current?.focus();
  }, [question, result, finished]);

  const changeMode = (m: DrillMode) => {
    setMode(m);
    newQuestion(m, question?.verb.id ?? null);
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

  const check = () => {
    if (!question || result) return;
    const { verb, person, kind } = question;

    let res: Result;
    if (kind === "perfektSentence") {
      const blanks = perfektBlanks(verb)!;
      const outcome = checkPerfektSentence(input, blanks);
      res = {
        correct: outcome.correct,
        umlautHint: outcome.participle === "umlaut",
        auxWrong: false,
        auxFormWrong: !outcome.auxCorrect,
        participleWrong: outcome.participle !== "correct",
        expected: `${blanks.aux} ${blanks.participle}`,
      };
    } else if (kind === "sentence") {
      const { answer } = sentenceBlank(verb)!;
      const outcome = checkAnswer(input, answer);
      res = { correct: outcome === "correct", umlautHint: outcome === "umlaut", auxWrong: false, expected: answer };
    } else if (kind === "present") {
      const { display, accepted } = presentAnswers(verb, person);
      const outcome = checkAnswer(input, accepted);
      res = { correct: outcome === "correct", umlautHint: outcome === "umlaut", auxWrong: false, expected: display };
    } else {
      const outcome = checkPerfekt(aux, input, verb);
      res = {
        correct: outcome.correct,
        umlautHint: outcome.participle === "umlaut",
        auxWrong: !outcome.auxCorrect,
        expected: perfektForms(verb)[person],
      };
    }
    setResult(res);
    recordResult(verb.id, res.correct);
    setAnswered((n) => n + 1);
    if (res.correct) setSessionCorrect((n) => n + 1);
    else setMissed((list) => (list.some((v) => v.id === verb.id) ? list : [...list, verb]));
  };

  const isLast = answered >= roundLength;
  const next = () => {
    if (isLast) {
      setFinished(true);
      if (!missesRound) onRoundEnd?.(sessionCorrect);
    }
    else newQuestion(mode, question?.verb.id ?? null);
  };

  if (!ready || !question) {
    return (
      <div role="status" className="py-16 text-center text-text-muted">
        {t("loading")}
      </div>
    );
  }

  const { verb, person, kind } = question;
  const translation = verb.translations[locale === "de" ? "en" : locale];
  const hasInput = input.trim().length > 0;
  const canSubmit = hasInput && (kind !== "perfekt" || aux !== null);
  const gap = kind === "sentence" ? sentenceBlank(verb) : null;
  const gaps = kind === "perfektSentence" ? perfektBlanks(verb) : null;
  const placeholder = {
    present: t("typeForm"),
    sentence: t("typeMissingWord"),
    perfekt: t("typePartizip"),
    perfektSentence: t("typeBothWords"),
  }[kind];
  // Each gap shows its word once answered: green if that word was right.
  const gapClass = (wrong = !result?.correct) =>
    "mx-0.5 inline-block min-w-16 border-b-4 px-1 " +
    (result ? (wrong ? "border-danger text-danger" : "border-success text-success") : "border-primary");
  // Why the primary action is disabled, spelled out.
  const missing = [kind === "perfekt" && aux === null ? t("missingAux") : null, !hasInput ? t("missingAnswer") : null].filter(Boolean);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (result) next();
    else if (canSubmit) check();
  };

  return (
    <div className="mx-auto w-full max-w-xl space-y-3">
      {/* Close + round progress. Not sticky: the page is short. */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-3">
          <Link
            href={exitHref}
            aria-label={t("closePractice")}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-xl text-text-muted shadow-soft hover:text-text"
          >
            <span aria-hidden="true">✕</span>
          </Link>
          <h1 id="drill-title" className="min-w-0 flex-1 truncate text-lg font-extrabold">
            {title ?? t("practiceTitle")}
          </h1>
          {!finished && (
            <dl className="flex shrink-0 items-baseline gap-3 text-sm">
              <div className="flex items-baseline gap-1">
                <dt className="sr-only">{t("question")}</dt>
                <dd dir="ltr" data-round-counter className="font-extrabold tabular-nums">
                  {`${Math.min(answered + (result ? 0 : 1), roundLength)} / ${roundLength}`}
                </dd>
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
          aria-labelledby="drill-title"
          aria-valuemin={0}
          aria-valuemax={roundLength}
          aria-valuenow={finished ? roundLength : answered}
          className="h-2 overflow-hidden rounded-full bg-surface-2"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${((finished ? roundLength : answered) / roundLength) * 100}%` }}
          />
        </div>
      </div>

      {finished && (
        <Summary
          correct={sessionCorrect}
          total={roundLength}
          missed={missed}
          bestStreak={bestStreak}
          exitHref={exitHref}
          exitLabel={exitLabel ?? t("backToList")}
          headingRef={summaryHeadingRef}
          onAgain={() => startRound(null)}
          onMissed={() => startRound(missed)}
          extra={missesRound ? null : summaryExtra?.(sessionCorrect)}
        />
      )}

      <section aria-labelledby="drill-title" hidden={finished} className="space-y-3">
        <form onSubmit={onSubmit} className="space-y-3" noValidate>
          {/* Prompt */}
          <div className="card-hero px-4 py-3 text-center">
            <p className="eyebrow mb-1">
              {
                {
                  present: t("tabs.praesens"),
                  perfekt: t("tabs.perfekt"),
                  sentence: t("sentenceEyebrow"),
                  perfektSentence: t("perfektSentenceEyebrow"),
                }[kind]
              }
            </p>
            {gaps ? (
              <>
                {/* The Perfekt sentence with the auxiliary and the participle left out: "Gestern ___ ich ___. (essen)". */}
                <p data-drill-sentence dir="ltr" lang="de" className="text-2xl font-extrabold leading-snug">
                  {gaps.before}
                  <span data-drill-gap className={gapClass(result?.auxFormWrong)}>
                    {result ? gaps.aux : <span className="sr-only">___</span>}
                  </span>
                  {gaps.between}
                  <span data-drill-gap className={gapClass(result?.participleWrong)}>
                    {result ? gaps.participle : <span className="sr-only">___</span>}
                  </span>
                  {gaps.after}
                </p>
                <p className="mt-1 text-lg font-bold">
                  <bdi dir="ltr" lang="de" className="text-primary">
                    ({verb.infinitive})
                  </bdi>
                </p>
                <p className="mt-1 text-sm text-text-muted">{verb.perfektExample![locale === "de" ? "en" : locale]}</p>
              </>
            ) : gap ? (
              <>
                {/* The sentence with its verb left out, then the verb to use: "Ich ___ um sieben Uhr auf. (aufstehen)". */}
                <p data-drill-sentence dir="ltr" lang="de" className="text-2xl font-extrabold leading-snug">
                  {gap.before}
                  <span data-drill-gap className={gapClass()}>
                    {result ? gap.answer : <span className="sr-only">___</span>}
                  </span>
                  {gap.after}
                </p>
                <p className="mt-1 text-lg font-bold">
                  <bdi dir="ltr" lang="de" className="text-primary">
                    ({verb.infinitive})
                  </bdi>
                </p>
                <p className="mt-1 text-sm text-text-muted">{verb.example[locale === "de" ? "en" : locale]}</p>
              </>
            ) : (
              <>
                {/* One line on a 375px phone, so the field and the button stay above the keyboard. */}
                <p data-drill-prompt dir="ltr" lang="de" className={"font-extrabold " + promptSize(`${PRONOUN[person]} · ${verb.infinitive}`)}>
                  <span className="text-primary">{PRONOUN[person]}</span>
                  {" · "}
                  {verb.infinitive}
                </p>
                <p className="mt-1 text-sm text-text-muted">{translation}</p>
              </>
            )}
            {kind === "present" && verb.separable && (
              <p className="mt-2 rounded-2xl bg-role-verb px-3 py-2 text-xs">{t("separableDrillHint", { prefix: verb.separable.prefix })}</p>
            )}
          </div>

          {/* Auxiliary choice (Perfekt) */}
          {kind === "perfekt" && (
            <div role="radiogroup" aria-label={t("chooseAux")} data-aux-choice className="grid grid-cols-2 gap-3">
              {(["haben", "sein"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={aux === a}
                  disabled={result !== null}
                  onClick={() => setAux(a)}
                  className="pill min-h-12 justify-center text-lg disabled:opacity-60"
                >
                  <bdi dir="ltr" lang="de">
                    {a}
                  </bdi>
                  {aux === a && <span aria-hidden="true"> ✓</span>}
                </button>
              ))}
            </div>
          )}

          {/* Answer input */}
          <div>
            <label htmlFor="verb-answer" className="sr-only">
              {placeholder}
            </label>
            <input
              id="verb-answer"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              // readOnly (not disabled) once answered: the value stays visible and focus moves to the button calmly.
              readOnly={result !== null}
              placeholder={placeholder}
              dir="ltr"
              lang="de"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="done"
              className="w-full rounded-full border-2 border-border bg-surface px-6 py-3 text-xl text-text shadow-soft outline-none placeholder:text-base placeholder:text-text-muted focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/30 read-only:opacity-60"
            />
          </div>
        </form>

        {/* ä ö ü ß and the button share one row right under the field: reachable with the keyboard open. */}
        <StickyActionBar
          inline
          ref={actionRef}
          label={
            result ? (
              <>
                {isLast ? t("finish") : t("next")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
              </>
            ) : (
              t("check")
            )
          }
          disabled={!result && !canSubmit}
          onAction={() => (result ? next() : check())}
          status={result ? null : missing.join(" · ")}
          toolbar={<SpecialCharBar compact disabled={result !== null} onInsert={insertChar} />}
        />

        {/* Feedback: live region always mounted, height reserved. */}
        <FeedbackRegion ref={feedbackRef}>
          {result && (
            <div className={"space-y-2 " + (result.correct ? "feedback-success" : "feedback-error")}>
              <div className="flex items-center gap-3">
                <Mascot
                  mood={result.correct ? "cheering" : "oops"}
                  size={56}
                  className={"shrink-0 " + (result.correct ? "motion-safe:animate-bounce-soft" : "")}
                />
                <p className="font-bold">
                  {result.correct ? `✓ ${t("correct")}` : `✗ ${t("wrong")}`}{" "}
                  <bdi dir="ltr" lang="de" className="font-extrabold text-text">
                    {gaps
                      ? verb.perfektExample!.de
                      : gap
                        ? `${gap.before}${result.expected}${gap.after}`
                        : `${PRONOUN[person]} ${result.expected}`}
                  </bdi>
                </p>
              </div>
              {result.umlautHint && <p className="feedback-hint">⚠ {t("umlautHint")}</p>}
              {result.auxWrong && <p className="feedback-hint">⚠ {t("auxHint", { aux: verb.perfekt.auxiliary })}</p>}
              {result.auxFormWrong && gaps && (
                <p className="feedback-hint">⚠ {t("auxFormHint", { aux: gaps.aux, verb: verb.perfekt.auxiliary })}</p>
              )}
              {feedbackExtra?.(verb, result.correct)}
            </div>
          )}
        </FeedbackRegion>
      </section>

      {/* Settings, below the exercise: the question, field and button stay in the top part of the screen. */}
      <div hidden={finished} className="space-y-3 border-t border-border pt-4">
        {fixedMode === undefined && (
          <div role="radiogroup" aria-label={t("mode")} className="flex gap-1 rounded-full border border-border bg-surface-2 p-1">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => changeMode(m)}
                className="pill flex-1 justify-center border-transparent bg-transparent"
              >
                {t(`modes.${m}`)}
              </button>
            ))}
          </div>
        )}
        <div className="text-end">
          <button type="button" onClick={() => setConfirmReset(true)} className="btn-ghost">
            {t("reset")}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title={t("resetConfirmTitle")}
        message={t("resetConfirmBody")}
        confirmLabel={t("reset")}
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          reset();
          setConfirmReset(false);
        }}
      />
    </div>
  );
}

/** End of a round: score, best streak, the verbs missed (each links to its page), then the next steps. */
function Summary({
  correct,
  total,
  missed,
  bestStreak,
  exitHref,
  exitLabel,
  headingRef,
  onAgain,
  onMissed,
  extra,
}: {
  correct: number;
  total: number;
  missed: readonly VerbEntry[];
  bestStreak: number;
  exitHref: string;
  exitLabel: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onAgain: () => void;
  onMissed: () => void;
  extra?: ReactNode;
}) {
  const t = useTranslations("Verbs");
  const locale = useLocale() as "en" | "fa" | "de";
  const format = useFormatter();
  const good = correct / total >= 0.8;
  return (
    <div data-round-summary className="space-y-4">
      <div className="card-hero space-y-4 p-6 text-center">
        <Mascot mood={good ? "celebrating" : "studying"} size={110} className="mx-auto" />
        <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold outline-none">
          {t("summaryTitle")}
        </h2>
        <p className="text-lg">{t("summaryScore", { correct, total })}</p>
        <p className="text-sm text-text-muted">
          {t("best")}: <span className="font-extrabold tabular-nums">{format.number(bestStreak)}</span>
        </p>
      </div>

      {extra}

      {missed.length > 0 ? (
        <section aria-labelledby="missed-title" className="card space-y-2 p-4">
          <h3 id="missed-title" className="font-extrabold">
            {t("missedTitle")}
          </h3>
          <ul className="divide-y divide-border">
            {missed.map((v) => (
              <li key={v.id}>
                <Link href={`/verbs/${v.id}`} className="flex items-baseline justify-between gap-3 py-2 hover:text-primary">
                  <bdi dir="ltr" lang="de" className="font-bold">
                    {v.infinitive}
                  </bdi>
                  <span className="truncate text-sm text-text-muted">{v.translations[locale === "de" ? "en" : locale]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="feedback-success text-center font-bold">✓ {t("noMisses")}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {missed.length > 0 && (
          <button type="button" data-practice-missed onClick={onMissed} className="btn btn-primary sm:col-span-2">
            {t("practiceMissed")}
          </button>
        )}
        <Link href={exitHref} className="btn btn-secondary">
          {exitLabel}
        </Link>
        <button
          type="button"
          data-practice-again
          onClick={onAgain}
          className={missed.length > 0 ? "btn btn-secondary" : "btn btn-primary"}
        >
          {t("practiceAgain")}
        </button>
      </div>
    </div>
  );
}
