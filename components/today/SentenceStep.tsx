"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { TodaySentence } from "@/lib/course";
import { useSpeakStore } from "@/stores/speakStore";
import SpeakButton from "../SpeakButton";
import { SpeakDetails, SpeakState, SpeakVerdict } from "../speak/SpeakParts";
import { useSpeakAttempt } from "../speak/useSpeakAttempt";
import FeedbackRegion from "../ui/FeedbackRegion";
import StickyActionBar from "../ui/StickyActionBar";
import { useScrollIntoViewOnChange } from "../ui/useScrollIntoViewOnChange";

/**
 * One dialogue sentence: listen without the text, show it, say it aloud. Said means checked by speech recognition, or
 * recorded and judged by the learner. Without a microphone (or when it fails) they can go on, but nothing is recorded
 * as said. Mount it with a key per sentence.
 */
export default function SentenceStep({
  sentence,
  nextLabel,
  onSaid,
  onNext,
}: {
  sentence: TodaySentence;
  nextLabel: string;
  /** The first scored attempt. */
  onSaid: () => void;
  onNext: () => void;
}) {
  const t = useTranslations("Today");
  const tS = useTranslations("Speak");
  const locale = useLocale();
  const tr = locale === "fa" ? "fa" : "en";
  const recordSpeak = useSpeakStore((s) => s.recordSpeak);
  const [shown, setShown] = useState(false);
  const [said, setSaid] = useState(false);
  const actionRef = useRef<HTMLButtonElement>(null);

  const speech = useSpeakAttempt({
    sentence: sentence.de,
    onScore: (_score, passed) => {
      recordSpeak(sentence.id, passed);
      setSaid(true);
      onSaid();
    },
    onJudged: () => actionRef.current?.focus({ preventScroll: true }),
  });
  const { attempt, busy, mode, known } = speech;
  const feedbackRef = useScrollIntoViewOnChange<HTMLDivElement>(attempt, { enabled: attempt !== null, focus: false, block: "nearest" });

  const noMicrophone = known && mode === null;
  const failed = attempt?.kind === "nothing" || attempt?.kind === "problem";
  const canGoOn = said || noMicrophone || failed;
  const next = (
    <>
      {nextLabel} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
    </>
  );
  const bar = !shown
    ? { label: t("showText"), action: () => setShown(true), disabled: false, status: null }
    : busy
      ? { label: <><span aria-hidden="true">■</span> {tS("stop")}</>, action: speech.stop, disabled: false, status: null }
      : canGoOn
        ? { label: next, action: onNext, disabled: false, status: null }
        : attempt?.kind === "recorded"
          ? { label: next, action: onNext, disabled: true, status: tS("judgeFirst") }
          : {
              label: <><span aria-hidden="true">🎤</span> {mode === "record" ? tS("record") : tS("speak")}</>,
              action: speech.say,
              disabled: !known,
              status: null,
            };

  return (
    <>
      <section className="card space-y-4 p-5 sm:p-6" data-sentence-step={shown ? "say" : "listen"}>
        <div className="flex items-start gap-3">
          <div className="flex shrink-0 flex-col gap-2">
            <SpeakButton text={sentence.de} compact hideText={!shown} clip={{ src: sentence.src }} />
            <SpeakButton text={sentence.de} compact slow hideText={!shown} clip={{ src: sentence.src }} />
          </div>
          {/* Invisible (also to screen readers) but in its place, so showing it moves nothing. */}
          <div className={"min-w-0 space-y-1 " + (shown ? "" : "invisible")}>
            <p dir="ltr" lang="de" className="text-xl font-extrabold" data-speak-sentence>
              {sentence.de}
            </p>
            <p lang={tr} className="text-sm text-text-muted">
              {sentence.translation[tr]}
            </p>
          </div>
        </div>
        {!shown ? (
          <p className="text-sm text-text-muted">{t("listenFirst")}</p>
        ) : noMicrophone ? (
          <p className="text-sm text-text-muted">{t("sayAlone")}</p>
        ) : (
          <SpeakState speech={speech} />
        )}
      </section>

      <FeedbackRegion ref={feedbackRef} size="sm">
        <SpeakVerdict attempt={attempt} />
      </FeedbackRegion>

      <SpeakDetails sentence={sentence} speech={speech} />

      <StickyActionBar
        ref={actionRef}
        label={bar.label}
        onAction={bar.action}
        disabled={bar.disabled}
        status={bar.status}
        statusLive={false}
        secondary={
          <button
            type="button"
            data-speak-again
            onClick={speech.say}
            disabled={!shown || busy || mode === null || !(said || failed)}
            className="pill min-h-11 disabled:opacity-50"
          >
            <span aria-hidden="true">🎤</span> {tS("tryAgain")}
          </button>
        }
      />
    </>
  );
}
