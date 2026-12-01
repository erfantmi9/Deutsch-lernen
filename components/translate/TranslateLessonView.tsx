"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { isMinorKind, checkLine, nextQueue, passageResult, pickReserve, weakWords } from "@/lib/translateCheck";
import type { InputMode, LineResult, MarkedWord, PassageResult, Problem, ProblemKind, VerbForms } from "@/lib/translateCheck";
import { stopSpeaking } from "@/lib/speech";
import { useTranslateStore } from "@/stores/translateStore";
import type { I18n2, I18n3 } from "@/types/common";
import type { TranslateLesson, TranslatePassage } from "@/types/translate";
import type { Conjugation } from "@/types/verb";
import PageHeader from "../PageHeader";
import SpeakButton from "../SpeakButton";
import SpecialCharBar from "../SpecialCharBar";
import Mascot from "../illustrations/Mascot";
import ConfirmDialog from "../ui/ConfirmDialog";
import FeedbackRegion from "../ui/FeedbackRegion";
import StickyActionBar from "../ui/StickyActionBar";
import { useScrollIntoViewOnChange } from "../ui/useScrollIntoViewOnChange";
import { ArticleBadge } from "../vocab/WordRow";
import { useSpeechRecognition } from "../speak/useSpeechRecognition";
import type { RecognitionProblem } from "../speak/useSpeechRecognition";

type Locale = "en" | "fa" | "de";

export interface LessonWord {
  id: string;
  article: string;
  word: string;
  plural: string;
  pluralOnly: boolean;
  translation: I18n2;
}

export interface LessonVerb {
  id: string;
  infinitive: string;
  translation: I18n2;
  present: Conjugation;
  perfekt: string;
}

const PERSON_LABEL: Record<keyof Conjugation, string> = {
  ich: "ich",
  du: "du",
  er_sie_es: "er/sie/es",
  wir: "wir",
  ihr: "ihr",
  sie_Sie: "sie/Sie",
};

const KIND_CLASS = (kind: ProblemKind | null): string =>
  kind === null
    ? "text-success"
    : isMinorKind(kind)
      ? "bg-warning-soft text-warning"
      : kind === "order"
        ? "bg-primary/15 text-primary underline decoration-wavy underline-offset-4"
        : "bg-danger-soft text-danger";

function MarkedLine({ words }: { words: MarkedWord[] }) {
  const t = useTranslations("Translate.problemKinds");
  return (
    <p dir="ltr" lang="de" className="flex flex-wrap gap-x-1.5 gap-y-2 text-lg font-bold leading-relaxed" data-translate-diff>
      {words.map((w, i) =>
        w.type === "extra" ? (
          <span key={i} data-kind={w.kind} className={"rounded-lg px-1.5 " + KIND_CLASS(w.kind)}>
            <span className="sr-only">{t(w.kind)}: </span>
            <s>{w.typed}</s>
          </span>
        ) : (
          <span key={i} data-kind={w.kind ?? "ok"} className={"rounded-lg px-1.5 " + KIND_CLASS(w.kind)}>
            {w.kind && <span className="sr-only">{t(w.kind)}: </span>}
            {w.expected}
            {w.typed !== null && (
              <span className="ms-1 text-sm font-normal opacity-80">
                (<s>{w.typed}</s>)
              </span>
            )}
          </span>
        ),
      )}
    </p>
  );
}

/** The problems of one line, explained; one word order remark is enough. */
function ProblemList({ problems }: { problems: Problem[] }) {
  const t = useTranslations("Translate");
  const shown = problems.filter((p, i) => p.kind !== "order" || problems.findIndex((q) => q.kind === "order") === i);
  if (shown.length === 0) return null;
  return (
    <ul className="space-y-1.5 text-sm">
      {shown.map((p, i) => (
        <li key={i} className="flex items-start gap-2" data-problem={p.kind}>
          <span aria-hidden="true" className={isMinorKind(p.kind) ? "text-warning" : "text-danger"}>
            •
          </span>
          <span>
            {t(`problems.${p.kind}`, { expected: p.expected ?? "", typed: p.typed ?? "" })}
            {p.verbId && (
              <>
                {" "}
                <Link href={`/verbs/${p.verbId}`} className="font-bold text-primary underline" target="_blank">
                  {t("verbTable")}
                </Link>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function LearnStep({ lesson, words, verbs, grammarTitles }: { lesson: TranslateLesson; words: LessonWord[]; verbs: LessonVerb[]; grammarTitles: Record<string, I18n3> }) {
  const t = useTranslations("Translate");
  const locale = useLocale() as Locale;
  const tr = locale === "de" ? "en" : locale;
  return (
    <div className="space-y-4" data-translate-learn>
      <section className="card space-y-3 p-5" aria-labelledby="tr-words">
        <h2 id="tr-words" className="text-lg font-extrabold">
          {t("wordsTitle")}
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {words.map((w) => (
            <li key={w.id} className="flex items-center gap-2 rounded-2xl border border-border p-2">
              <SpeakButton text={w.pluralOnly ? w.word : `${w.article} ${w.word}`} compact hideText plain />
              <span className="min-w-0 flex-1">
                <span dir="ltr" lang="de" className="inline-flex flex-wrap items-center gap-1.5">
                  <ArticleBadge article={w.article} pluralOnly={w.pluralOnly} />
                  <span className="font-extrabold">{w.word}</span>
                  {!w.pluralOnly && w.plural !== w.word && <span className="text-xs text-text-muted">· die {w.plural}</span>}
                </span>
                <span lang={tr} className="block text-sm text-text-muted">
                  {w.translation[tr]}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card space-y-3 p-5" aria-labelledby="tr-verbs">
        <h2 id="tr-verbs" className="text-lg font-extrabold">
          {t("verbsTitle")}
        </h2>
        <ul className="space-y-3">
          {verbs.map((v) => (
            <li key={v.id} className="rounded-2xl border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <SpeakButton text={v.infinitive} compact hideText plain />
                <Link href={`/verbs/${v.id}`} dir="ltr" lang="de" className="text-lg font-extrabold text-primary hover:underline">
                  {v.infinitive}
                </Link>
                <span lang={tr} className="text-sm text-text-muted">
                  {v.translation[tr]}
                </span>
              </div>
              <dl dir="ltr" lang="de" className="mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5 text-sm sm:grid-cols-3">
                {(Object.keys(PERSON_LABEL) as (keyof Conjugation)[]).map((p) => (
                  <div key={p} className="flex gap-1.5">
                    <dt className="text-text-muted">{PERSON_LABEL[p]}</dt>
                    <dd className="font-bold">{v.present[p]}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-1 text-sm">
                <span className="text-text-muted">{t("perfekt")}</span>{" "}
                <bdi dir="ltr" lang="de" className="font-bold">
                  {v.perfekt}
                </bdi>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="card space-y-3 p-5" aria-labelledby="tr-grammar">
        <h2 id="tr-grammar" className="text-lg font-extrabold">
          {t("grammarTitle")}
        </h2>
        {lesson.grammar.map((g) => (
          <div key={g.id} className="space-y-1.5 rounded-2xl border border-border p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-extrabold">{grammarTitles[g.id]?.[locale] ?? g.id}</h3>
              <Link href={`/grammar/${g.id}`} className="text-sm font-bold text-primary underline">
                {t("openLesson")}
              </Link>
            </div>
            <p lang={tr}>{g.tip[tr]}</p>
            <p className="flex items-center gap-2">
              <SpeakButton text={g.example.de} compact hideText plain />
              <span>
                <span dir="ltr" lang="de" className="block font-bold">
                  {g.example.de}
                </span>
                <span lang={tr} className="block text-sm text-text-muted">
                  {g.example[tr]}
                </span>
              </span>
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}

type Phase = "learn" | "practice" | "done";

/**
 * One Übersetzen lesson: learn the words, verbs and grammar points, then translate Farsi passages line by line, typed
 * or spoken. Every passage gets a score from 1 to 10 and its mistakes explained; a passage with real mistakes comes
 * back later, with a reserve passage on the same words in between, until the lesson's queue is empty.
 */
export default function TranslateLessonView({
  lesson,
  words,
  verbs,
  grammarTitles,
  forms: formsRecord,
  next,
}: {
  lesson: TranslateLesson;
  words: LessonWord[];
  verbs: LessonVerb[];
  grammarTitles: Record<string, I18n3>;
  /** Verb form → verb ids, for the verbs the lesson's answers use. */
  forms: Record<string, string[]>;
  next: { id: string; title: I18n3 } | null;
}) {
  const t = useTranslations("Translate");
  const tSpeak = useTranslations("Speak");
  const locale = useLocale() as Locale;
  const tr = locale === "de" ? "en" : locale;
  const forms: VerbForms = useMemo(() => new Map(Object.entries(formsRecord).map(([k, v]) => [k, new Set(v)])), [formsRecord]);
  const byId = useMemo(() => new Map(lesson.passages.map((p) => [p.id, p])), [lesson]);
  const mainIds = useMemo(() => lesson.passages.filter((p) => !p.reserve).map((p) => p.id), [lesson]);

  const recordPassage = useTranslateStore((s) => s.recordPassage);
  const recordRound = useTranslateStore((s) => s.recordRound);
  useEffect(() => {
    void useTranslateStore.persist.rehydrate();
  }, []);

  const recognition = useSpeechRecognition();

  const [phase, setPhase] = useState<Phase>("learn");
  const [queue, setQueue] = useState<string[]>(mainIds);
  const [used, setUsed] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState(0);
  const [scoreSum, setScoreSum] = useState(0);
  const [firstTry, setFirstTry] = useState(0);
  const [seenProblems, setSeenProblems] = useState<Partial<Record<ProblemKind, number>>>({});
  const [inputs, setInputs] = useState<string[]>([]);
  const [spoken, setSpoken] = useState<({ text: string; alternatives: string[] } | null)[]>([]);
  const [listeningLine, setListeningLine] = useState<number | null>(null);
  const [speechProblem, setSpeechProblem] = useState<RecognitionProblem | null>(null);
  const [result, setResult] = useState<PassageResult | null>(null);
  const [reserve, setReserve] = useState<string | null>(null);
  const [overridden, setOverridden] = useState<boolean[]>([]);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [average, setAverage] = useState(0);

  const inputRefs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const focused = useRef(0);
  const actionRef = useRef<HTMLButtonElement>(null);
  const feedbackRef = useScrollIntoViewOnChange<HTMLDivElement>(result, { enabled: result !== null, focus: false, block: "nearest" });

  useEffect(() => () => stopSpeaking(), []);

  const passage: TranslatePassage | null = phase === "practice" ? (byId.get(queue[0]) ?? null) : null;
  const passageId = passage?.id ?? null;

  // Fresh, empty fields for every new passage.
  useEffect(() => {
    if (!passage) return;
    setInputs(passage.lines.map(() => ""));
    setSpoken(passage.lines.map(() => null));
    setOverridden(passage.lines.map(() => false));
    setResult(null);
    setReserve(null);
    setSpeechProblem(null);
    requestAnimationFrame(() => inputRefs.current[0]?.focus({ preventScroll: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passageId, attempts[passageId ?? ""]]);

  const startPractice = () => {
    stopSpeaking();
    setPhase("practice");
    window.scrollTo({ top: 0 });
  };

  const restart = () => {
    recognition.stop();
    setQueue(mainIds);
    setUsed(new Set());
    setAttempts({});
    setChecked(0);
    setScoreSum(0);
    setFirstTry(0);
    setSeenProblems({});
    setResult(null);
    setPhase("learn");
    window.scrollTo({ top: 0 });
  };

  const setInput = (i: number, value: string) => setInputs((xs) => xs.map((x, k) => (k === i ? value : x)));

  const insert = (ch: string) => {
    const i = focused.current;
    const el = inputRefs.current[i];
    if (!el || result) return;
    const value = inputs[i] ?? "";
    const s = el.selectionStart ?? value.length;
    const e = el.selectionEnd ?? value.length;
    setInput(i, value.slice(0, s) + ch + value.slice(e));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + ch.length, s + ch.length);
    });
  };

  const listen = (i: number) => {
    if (recognition.listening || result) return;
    stopSpeaking();
    setSpeechProblem(null);
    setListeningLine(i);
    recognition.start(
      (alternatives) => {
        setListeningLine(null);
        if (alternatives.length === 0) return;
        setInput(i, alternatives[0]);
        setSpoken((xs) => xs.map((x, k) => (k === i ? { text: alternatives[0], alternatives } : x)));
      },
      (problem) => {
        setListeningLine(null);
        setSpeechProblem(problem);
      },
    );
  };

  const complete = passage !== null && inputs.length === passage.lines.length && inputs.every((x) => x.trim() !== "");

  const check = () => {
    if (!passage || !complete || result) return;
    recognition.stop();
    const lines: LineResult[] = passage.lines.map((l, i) => {
      const s = spoken[i];
      const mode: InputMode = s && s.text === inputs[i] ? "spoken" : "typed";
      return checkLine(l.de, mode === "spoken" ? s!.alternatives : [inputs[i]], forms, mode);
    });
    const r = passageResult(lines);
    setResult(r);
    recordPassage();
    setChecked((n) => n + 1);
    setScoreSum((n) => n + r.score);
    if (r.passed && !passage.reserve && !attempts[passage.id]) setFirstTry((n) => n + 1);
    setSeenProblems((seen) => {
      const out = { ...seen };
      for (const l of lines) for (const k of new Set(l.problems.map((p) => p.kind))) out[k] = (out[k] ?? 0) + 1;
      return out;
    });
    if (!r.passed) {
      const pick = pickReserve(lesson.passages, used, weakWords(lines.flatMap((l) => l.problems), forms));
      setReserve(pick && !queue.includes(pick.id) ? pick.id : null);
    }
    requestAnimationFrame(() => actionRef.current?.focus({ preventScroll: true }));
  };

  const passedNow = result !== null && result.lines.every((l, i) => l.passed || overridden[i]);

  const advance = () => {
    if (!passage || !result) return;
    const q = nextQueue(queue, passedNow, passedNow ? null : reserve);
    if (!passedNow) {
      setAttempts((a) => ({ ...a, [passage.id]: (a[passage.id] ?? 0) + 1 }));
      if (reserve) setUsed((u) => new Set(u).add(reserve));
    }
    setQueue(q);
    if (q.length === 0) {
      const avg = Math.round((scoreSum / Math.max(checked, 1)) * 10) / 10;
      setAverage(avg);
      recordRound(lesson.id, avg);
      setPhase("done");
      window.scrollTo({ top: 0 });
    }
  };

  const total = new Set([...mainIds, ...used]).size;
  const doneCount = total - queue.length;

  const bar =
    phase === "learn"
      ? { label: t("start"), action: startPractice, disabled: false, status: null }
      : phase === "done"
        ? { label: t("again"), action: restart, disabled: false, status: null }
        : recognition.listening
          ? {
              label: (
                <>
                  <span aria-hidden="true">■</span> {t("stop")}
                </>
              ),
              action: () => recognition.stop(),
              disabled: false,
              status: null,
            }
          : result
            ? {
                label:
                  queue.length === 1 && passedNow ? (
                    t("finish")
                  ) : (
                    <>
                      {t("next")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
                    </>
                  ),
                action: advance,
                disabled: false,
                status: null,
              }
            : { label: t("check"), action: check, disabled: !complete, status: complete ? null : t("fillAll") };

  const fixedKinds = (Object.entries(seenProblems) as [ProblemKind, number][]).filter(([k]) => !isMinorKind(k));
  const title = `${t("lesson", { n: lesson.order })} · ${lesson.title[locale]}`;

  // ---- learn: a normal page, nothing to type; Start sits in the fixed bar ----
  if (phase === "learn") {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <PageHeader title={title} subtitle={t("subtitle")} compact="always" />
        <p className="eyebrow">{t("learnTitle")}</p>
        <LearnStep lesson={lesson} words={words} verbs={verbs} grammarTitles={grammarTitles} />
        <StickyActionBar ref={actionRef} label={t("start")} onAction={startPractice} statusLive={false} />
      </div>
    );
  }

  // ---- practice and result: focus mode (no site header / bottom nav), nothing fixed to the screen edge ----
  // Close (back to the learn step, asks first) + title. Not sticky: nothing has to follow the keyboard.
  const topBar = (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => (phase === "done" ? restart() : setConfirmRestart(true))}
        disabled={recognition.listening}
        aria-label={t("backToLearn")}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-xl text-text-muted shadow-soft hover:text-text disabled:opacity-50"
      >
        <span aria-hidden="true">✕</span>
      </button>
      <h1 className="min-w-0 flex-1 truncate text-lg font-extrabold">{title}</h1>
    </div>
  );

  return (
    <div data-focus-mode className="mx-auto w-full max-w-2xl space-y-3">
      {topBar}

      {phase === "practice" && passage && (
        <>
          <section className="space-y-3" aria-labelledby="tr-q" data-passage={passage.id}>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p id="tr-q" className="eyebrow">
                  {t("passage", { n: checked + (result ? 0 : 1) })} · {t("left", { count: queue.length })}
                </p>
                <span className="flex gap-1.5">
                  {passage.reserve && <span className="pill pointer-events-none min-h-0 py-0.5 text-xs">{t("extra")}</span>}
                  {(attempts[passage.id] ?? 0) > 0 && <span className="pill pointer-events-none min-h-0 py-0.5 text-xs">{t("retry")}</span>}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(doneCount / Math.max(total, 1)) * 100}%` }} />
              </div>
            </div>
            <p className="text-sm text-text-muted">{t("ask")}</p>
            {/* ä ö ü ß above the lines, like an editor toolbar: always on screen, whichever line is being typed (the row
                under the last line can sit behind a small phone's keyboard). Kept mounted, so checking moves nothing. */}
            <SpecialCharBar compact disabled={result !== null} onInsert={insert} />

            <ol className="space-y-3">
              {passage.lines.map((l, i) => {
                const lr = result?.lines[i] ?? null;
                return (
                  <li key={i} className="space-y-1.5" data-line={i}>
                    <p lang={tr} className="font-bold">
                      <span className="sr-only">{t("line", { n: i + 1 })}: </span>
                      {tr === "fa" ? l.fa : l.en}
                    </p>
                    <div className="flex items-start gap-2">
                      <label className="block min-w-0 flex-1">
                        <span className="sr-only">{t("line", { n: i + 1 })}</span>
                        <textarea
                          ref={(el) => {
                            inputRefs.current[i] = el;
                          }}
                          rows={1}
                          dir="ltr"
                          lang="de"
                          value={inputs[i] ?? ""}
                          readOnly={result !== null}
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="sentences"
                          spellCheck={false}
                          enterKeyHint={i === passage.lines.length - 1 ? "done" : "next"}
                          onFocus={() => {
                            focused.current = i;
                          }}
                          onChange={(e) => setInput(i, e.target.value.replace(/\n/gu, " "))}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter" || e.shiftKey) return;
                            e.preventDefault();
                            if (i < passage.lines.length - 1) inputRefs.current[i + 1]?.focus();
                            else check();
                          }}
                          placeholder={t("placeholder")}
                          className="w-full resize-none rounded-3xl border-2 border-border bg-surface px-4 py-2.5 text-lg font-bold outline-none read-only:opacity-60 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/30"
                        />
                      </label>
                      {recognition.supported && (
                        <button
                          type="button"
                          onClick={() => (listeningLine === i ? recognition.stop() : listen(i))}
                          disabled={result !== null || (recognition.listening && listeningLine !== i)}
                          aria-pressed={listeningLine === i}
                          aria-label={listeningLine === i ? t("stop") : `${t("speak")} (${t("line", { n: i + 1 })})`}
                          className="pill h-12 w-12 shrink-0 justify-center px-0 disabled:opacity-50"
                          data-mic={i}
                        >
                          <span aria-hidden="true">{listeningLine === i ? "■" : "🎤"}</span>
                        </button>
                      )}
                    </div>
                    {listeningLine === i && (
                      <p dir="ltr" lang="de" className="text-sm font-bold text-text-muted">
                        {recognition.interim ? `${recognition.interim}…` : t("listening")}
                      </p>
                    )}
                    {!result && spoken[i] && spoken[i]!.text === inputs[i] && <p className="text-xs text-text-muted">{t("speechNote")}</p>}

                    {lr && (
                      <div className={"space-y-2 rounded-2xl border p-3 " + (lr.passed || overridden[i] ? "border-success/40" : "border-danger/40")} data-line-result={lr.passed ? "passed" : "failed"}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm text-text-muted">{t("model")}</span>
                          <span className={"rounded-full px-2.5 py-0.5 text-sm font-extrabold " + (lr.passed ? "bg-success/15 text-success" : "bg-danger-soft text-danger")}>
                            {t("lineScore", { score: lr.score })}
                          </span>
                        </div>
                        <MarkedLine words={lr.words} />
                        <ProblemList problems={lr.problems} />
                        {!lr.passed && (
                          <p className="text-sm text-text-muted">
                            {t("yourAnswer")}{" "}
                            <bdi dir="ltr" lang="de" className="font-bold text-text">
                              {lr.answer}
                            </bdi>
                          </p>
                        )}
                        {l.de.length > 1 && (
                          <details className="text-sm">
                            <summary className="cursor-pointer font-bold text-primary">{t("others")}</summary>
                            <ul dir="ltr" lang="de" className="mt-1 list-inside list-disc space-y-0.5">
                              {l.de
                                .filter((d) => d !== lr.closest)
                                .map((d) => (
                                  <li key={d}>{d}</li>
                                ))}
                            </ul>
                          </details>
                        )}
                        {!lr.passed &&
                          (overridden[i] ? (
                            <p className="text-sm font-bold text-success">✓ {t("alsoCorrectDone")}</p>
                          ) : (
                            <div className="space-y-1">
                              <button
                                type="button"
                                onClick={() => setOverridden((xs) => xs.map((x, k) => (k === i ? true : x)))}
                                className="pill min-h-10 text-sm"
                                data-also-correct={i}
                              >
                                {t("alsoCorrect")}
                              </button>
                              <p className="text-xs text-text-muted">{t("alsoCorrectNote")}</p>
                            </div>
                          ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Check / Next right under the last line, in the flow: nothing fixed to push around. Enter on the last line checks too. */}
          <StickyActionBar
            inline
            ref={actionRef}
            label={bar.label}
            onAction={bar.action}
            disabled={bar.disabled}
            status={bar.status}
            statusLive={false}
          />

          <FeedbackRegion ref={feedbackRef} size="sm">
            {speechProblem ? (
              <p className="feedback-error">{tSpeak(`problems.${speechProblem}`)}</p>
            ) : result ? (
              <div className={passedNow ? "feedback-success" : "feedback-error"} data-passage-score={result.score}>
                <p className="flex flex-wrap items-baseline gap-x-3 font-extrabold">
                  <span>
                    {t("scoreLabel")}: <span className="text-2xl">{t("score", { score: result.score })}</span>
                  </span>
                </p>
                <p className="font-bold">
                  {passedNow ? (result.score === 10 ? `✓ ${t("perfect")}` : `✓ ${t("passed")}`) : `✗ ${t("failed")}`}
                  {!passedNow && reserve ? ` ${t("failedExtra")}` : ""}
                </p>
              </div>
            ) : null}
          </FeedbackRegion>
        </>
      )}

      {phase === "done" && (
        <>
          <section className="card-hero space-y-4 p-6 text-center" data-translate-done>
            <Mascot mood={average >= 8 ? "celebrating" : "listening"} size={110} className="mx-auto" />
            <h2 className="text-2xl font-extrabold">{t("done")}</h2>
            <p className="text-lg font-extrabold text-primary">{t("average", { score: String(average) })}</p>
            <p>{t("firstTry", { count: firstTry, total: mainIds.length })}</p>
            <div className="space-y-2 text-start">
              <h3 className="font-extrabold">{t("fixedTitle")}</h3>
              {fixedKinds.length === 0 ? (
                <p className="text-text-muted">{t("fixedNone")}</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {fixedKinds.map(([k, n]) => (
                    <li key={k} className="pill pointer-events-none">
                      ✓ {t(`problemKinds.${k}`)} <span className="text-xs opacity-70">{t("timesCount", { count: n })}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {next && (
                <Link href={`/translate/${next.id}`} className="pill min-h-11">
                  {t("nextLesson")}: {next.title[locale]}
                </Link>
              )}
              <Link href="/translate" className="pill min-h-11">
                {t("allLessons")}
              </Link>
            </div>
          </section>
          <StickyActionBar inline ref={actionRef} label={bar.label} onAction={bar.action} statusLive={false} />
        </>
      )}

      <ConfirmDialog
        open={confirmRestart}
        title={t("restartTitle")}
        message={t("restartMessage")}
        confirmLabel={t("backToLearn")}
        onCancel={() => setConfirmRestart(false)}
        onConfirm={() => {
          setConfirmRestart(false);
          restart();
        }}
      />
    </div>
  );
}
