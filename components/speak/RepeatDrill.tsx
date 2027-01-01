"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DICTATION_LEVELS, DICTATION_ROUND, levelOf, pickRound } from "@/lib/dictation";
import type { DictationLevel, DictationSentence } from "@/lib/dictation";
import { stopSpeaking } from "@/lib/speech";
import { useSpeakStore } from "@/stores/speakStore";
import PageHeader from "../PageHeader";
import SpeakButton from "../SpeakButton";
import Mascot from "../illustrations/Mascot";
import ConfirmDialog from "../ui/ConfirmDialog";
import FeedbackRegion from "../ui/FeedbackRegion";
import StickyActionBar from "../ui/StickyActionBar";
import { useScrollIntoViewOnChange } from "../ui/useScrollIntoViewOnChange";
import SpeechGate from "../listen/SpeechGate";
import { SpeakDetails, SpeakState, SpeakVerdict } from "./SpeakParts";
import { useSpeakAttempt } from "./useSpeakAttempt";

export type RepeatItem = DictationSentence & { src: string | null };

type Locale = "en" | "fa" | "de";

/**
 * Nachsprechen: hear a sentence, say it. With speech recognition the sentence is checked word by word; without it (or
 * when the learner prefers) they record themselves, compare with the original and judge it themselves. Rounds, levels
 * and sentences are the dictation's, so both drills grow with the same content.
 */
export default function RepeatDrill({ pool }: { pool: RepeatItem[] }) {
  const t = useTranslations("Speak");
  const tLevels = useTranslations("Listen.dictation.levels");
  const tL = useTranslations("Listen");
  const tUi = useTranslations("Ui");
  const locale = useLocale() as Locale;
  const tr = locale === "de" ? "en" : locale;

  const passedIds = useSpeakStore((s) => s.speakPassed);
  const recordSpeak = useSpeakStore((s) => s.recordSpeak);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(useSpeakStore.persist.rehydrate()).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const [level, setLevel] = useState<DictationLevel>("short");
  const [round, setRound] = useState<RepeatItem[] | null>(null);
  const [index, setIndex] = useState(0);
  /** Best score per sentence of the round (0 to 1), and whether it was said well enough. */
  const [scores, setScores] = useState<{ score: number; passed: boolean }[]>([]);
  const [finished, setFinished] = useState(false);
  const [pendingLevel, setPendingLevel] = useState<DictationLevel | null>(null);

  const actionRef = useRef<HTMLButtonElement>(null);

  useEffect(() => () => stopSpeaking(), []);

  const sentence = round?.[index] ?? null;
  const recorded = pool.length > 0 && pool.every((s) => s.src !== null);
  const passedSet = useMemo(() => new Set(passedIds), [passedIds]);
  const counts = useMemo(() => {
    const c = { short: { total: 0, done: 0 }, medium: { total: 0, done: 0 }, long: { total: 0, done: 0 } };
    for (const s of pool) {
      const l = levelOf(s.de);
      if (!l) continue;
      c[l].total++;
      if (passedSet.has(s.id)) c[l].done++;
    }
    return c;
  }, [pool, passedSet]);

  /** Keeps the best attempt of the current sentence. */
  const score = (value: number, passed: boolean) => {
    if (!sentence) return;
    setScores((s) => {
      const next = [...s];
      const prev = next[index];
      if (!prev || value > prev.score) next[index] = { score: value, passed: passed || !!prev?.passed };
      return next;
    });
    recordSpeak(sentence.id, passed);
  };

  const speech = useSpeakAttempt({
    sentence: sentence?.de ?? null,
    onScore: (value, passed) => score(value, passed),
    onJudged: () => actionRef.current?.focus({ preventScroll: true }),
  });
  const { known, canCheck, canRecord, mode, busy, attempt } = speech;

  const start = (l: DictationLevel) => {
    const previous = new Set(round?.map((s) => s.id) ?? []);
    speech.reset();
    setLevel(l);
    setRound(pickRound(pool, l, passedSet, Math.random, DICTATION_ROUND, previous));
    setIndex(0);
    setScores([]);
    setFinished(false);
    stopSpeaking();
  };

  const feedbackRef = useScrollIntoViewOnChange<HTMLDivElement>(attempt, { enabled: attempt !== null, focus: false, block: "nearest" });

  const attempted = scores[index] !== undefined;
  const isLast = round !== null && index >= round.length - 1;
  const advance = () => {
    if (!round || !attempted || busy) return;
    speech.clear();
    if (isLast) {
      stopSpeaking();
      setFinished(true);
    } else {
      setIndex(index + 1);
    }
  };

  const pickLevel = (l: DictationLevel) => {
    if (round && !finished && scores.length > 0) setPendingLevel(l);
    else if (round === null) setLevel(l);
    else start(l);
  };

  const micLabel = (
    <>
      <span aria-hidden="true">🎤</span> {mode === "record" ? t("record") : t("speak")}
    </>
  );

  const bar =
    round === null
      ? { label: tL("start"), action: () => start(level), disabled: mode === null, status: null }
      : finished
        ? { label: tL("again"), action: () => start(level), disabled: false, status: null }
        : busy
          ? {
              label: (
                <>
                  <span aria-hidden="true">■</span> {t("stop")}
                </>
              ),
              action: speech.stop,
              disabled: false,
              status: null,
            }
          : attempted
            ? {
                label: isLast ? (
                  tL("result")
                ) : (
                  <>
                    {tL("next")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
                  </>
                ),
                action: advance,
                disabled: false,
                status: null,
              }
            : attempt?.kind === "recorded"
              ? { label: tL("next"), action: advance, disabled: true, status: t("judgeFirst") }
              : { label: micLabel, action: speech.say, disabled: mode === null, status: null };

  /** Speak / record again after an attempt (the bar has moved on to Next). Always there during a round, disabled until then. */
  const again =
    round !== null && !finished ? (
      <button
        type="button"
        onClick={speech.say}
        disabled={!attempted || busy}
        className="pill min-h-11 disabled:opacity-50"
        data-speak-again
      >
        <span aria-hidden="true">🎤</span> {t("tryAgain")}
      </button>
    ) : null;

  const average = scores.length === 0 ? 0 : scores.reduce((n, s) => n + s.score, 0) / (round?.length ?? 1);
  const percent = Math.round(average * 100);

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <PageHeader title={t("title")} subtitle={t("subtitle")} compact="always" />

      <SpeechGate recorded={recorded}>
        {known && mode === null && <p className="feedback-hint">{t("unsupported")}</p>}

        {known && mode !== null && (
          <>
            {canCheck && canRecord && (
              <div role="group" aria-label={t("modeLabel")} className="flex flex-wrap gap-2">
                {(["check", "record"] as const).map((m) => (
                  <button key={m} type="button" aria-pressed={mode === m} disabled={busy} onClick={() => speech.pickMode(m)} className="pill">
                    {t(`modes.${m}`)}
                  </button>
                ))}
              </div>
            )}
            {!canCheck && <p className="text-sm text-text-muted">{t("recordOnly")}</p>}

            <div role="group" aria-label={tL("dictation.levelLabel")} className="flex flex-wrap gap-2">
              {DICTATION_LEVELS.map((l) => (
                <button key={l} type="button" aria-pressed={level === l} disabled={busy} onClick={() => pickLevel(l)} className="pill">
                  {tLevels(l)}
                  <span className="text-xs font-bold opacity-70" aria-hidden={!ready || undefined}>
                    {ready ? ` · ${counts[l].done}/${counts[l].total}` : ""}
                  </span>
                </button>
              ))}
            </div>

            {round === null ? (
              <section className="card space-y-3 p-5">
                <p>{t("intro")}</p>
                <ul className="list-inside list-disc space-y-1 text-sm text-text-muted">
                  <li>{t("tipListen")}</li>
                  <li>{mode === "check" ? t("tipCheck") : t("tipRecord")}</li>
                  <li>{t("tipLevel", { count: DICTATION_ROUND })}</li>
                </ul>
              </section>
            ) : finished ? (
              <section className="card-hero space-y-4 p-6 text-center">
                <Mascot mood={percent >= 80 ? "celebrating" : "listening"} size={110} className="mx-auto" />
                <h2 className="text-2xl font-extrabold">{tL("done")}</h2>
                <ul className="space-y-2 text-start">
                  {round.map((s, i) => {
                    const ok = !!scores[i]?.passed;
                    return (
                      <li key={s.id} className="flex items-start gap-2">
                        <span aria-hidden="true" className={ok ? "text-success" : "text-danger"}>
                          {ok ? "✓" : "✗"}
                        </span>
                        <span className="sr-only">{ok ? tL("correct") : tL("wrong")}</span>
                        <bdi dir="ltr" lang="de" className="font-bold">
                          {s.de}
                        </bdi>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : (
              sentence && (
                <section className="card space-y-4 p-5 sm:p-6" aria-labelledby="speak-q">
                  <p id="speak-q" className="eyebrow">
                    {t("question", { current: index + 1, total: round.length })}
                  </p>
                  <div className="flex items-start gap-3">
                    <div className="flex shrink-0 flex-col gap-2">
                      <SpeakButton text={sentence.de} compact clip={{ src: sentence.src }} />
                      <SpeakButton text={sentence.de} compact slow clip={{ src: sentence.src }} />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p dir="ltr" lang="de" className="text-xl font-extrabold" data-speak-sentence>
                        {sentence.de}
                      </p>
                      <p lang={tr} className="text-sm text-text-muted">
                        {sentence.translation[tr]}
                      </p>
                    </div>
                  </div>
                  <SpeakState speech={speech} />
                </section>
              )
            )}

            {round !== null && (
              <FeedbackRegion ref={feedbackRef} size="sm">
                {finished ? (
                  <p className="text-center text-lg font-extrabold text-primary">{t("average", { percent })}</p>
                ) : (
                  <SpeakVerdict attempt={attempt} />
                )}
              </FeedbackRegion>
            )}

            {sentence && !finished && <SpeakDetails sentence={sentence} speech={speech} />}

            <StickyActionBar ref={actionRef} label={bar.label} onAction={bar.action} disabled={bar.disabled} status={bar.status} statusLive={false} secondary={again} />
          </>
        )}
      </SpeechGate>

      <ConfirmDialog
        open={pendingLevel !== null}
        title={tUi("restartTitle")}
        message={tUi("restartMessage", { done: scores.filter(Boolean).length })}
        confirmLabel={tUi("restartAction")}
        onCancel={() => setPendingLevel(null)}
        onConfirm={() => {
          if (pendingLevel) start(pendingLevel);
          setPendingLevel(null);
        }}
      />
    </div>
  );
}
