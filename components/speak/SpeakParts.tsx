"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { stopSpeaking } from "@/lib/speech";
import SpeakButton from "../SpeakButton";
import SpeakDiff from "./SpeakDiff";
import type { Attempt, SpeakAttemptApi } from "./useSpeakAttempt";

/* What the learner sees around an attempt (useSpeakAttempt). Shared by the speaking drill and /today. */

/** Plays the learner's own recording. */
function MyVoiceButton({ url }: { url: string }) {
  const t = useTranslations("Speak");
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const a = new Audio(url);
    a.onended = a.onpause = () => setPlaying(false);
    audio.current = a;
    return () => {
      a.onended = a.onpause = null;
      a.pause();
      audio.current = null;
    };
  }, [url]);
  return (
    <button
      type="button"
      data-my-voice
      aria-pressed={playing}
      onClick={() => {
        const a = audio.current;
        if (!a) return;
        if (playing) {
          a.pause();
          return;
        }
        stopSpeaking();
        a.currentTime = 0;
        a.play().then(
          () => setPlaying(true),
          () => setPlaying(false),
        );
      }}
      className="pill min-h-11"
    >
      <span aria-hidden="true">{playing ? "■" : "▶"}</span> {playing ? t("stopMyVoice") : t("myVoice")}
    </button>
  );
}

/** What to do now, or what is going on (listening, recording), and the words heard so far. */
export function SpeakState({ speech }: { speech: SpeakAttemptApi }) {
  const t = useTranslations("Speak");
  return (
    <>
      <p className="text-sm text-text-muted" data-speak-state>
        {speech.listening ? t("listening") : speech.recording ? t("recording") : speech.mode === "record" ? t("askRecord") : t("ask")}
      </p>
      {speech.listening && speech.interim && (
        <p dir="ltr" lang="de" className="font-bold text-text-muted">
          {speech.interim}…
        </p>
      )}
    </>
  );
}

/** The one-line result of an attempt, for the page's FeedbackRegion. */
export function SpeakVerdict({ attempt }: { attempt: Attempt | null }) {
  const t = useTranslations("Speak");
  return attempt?.kind === "checked" ? (
    <div className={attempt.result.passed ? "feedback-success" : "feedback-error"}>
      <p className="font-extrabold">
        {attempt.result.passed
          ? attempt.result.ok === attempt.result.total
            ? `✓ ${t("perfect")}`
            : `✓ ${t("passed")}`
          : `✗ ${t("notYet")}`}{" "}
        <span className="font-bold">{t("wordsUnderstood", { ok: attempt.result.ok, total: attempt.result.total })}</span>
      </p>
    </div>
  ) : attempt?.kind === "nothing" ? (
    <p className="feedback-hint">{t("heardNothing")}</p>
  ) : attempt?.kind === "problem" ? (
    <p className="feedback-error">{t(`problems.${attempt.problem}`)}</p>
  ) : attempt?.kind === "recorded" && attempt.judged !== null ? (
    <p className={attempt.judged ? "feedback-success" : "feedback-hint"}>{attempt.judged ? `✓ ${t("judgedYes")}` : t("judgedNo")}</p>
  ) : null;
}

/** Below the result: what was understood word by word, or the learner's recording to compare and judge. */
export function SpeakDetails({ sentence, speech }: { sentence: { de: string; src: string | null }; speech: SpeakAttemptApi }) {
  const t = useTranslations("Speak");
  const { attempt } = speech;
  return (
    <>
      {attempt?.kind === "checked" && (
        <section className="card space-y-3 p-5" aria-label={t("checked")}>
          <SpeakDiff result={attempt.result} />
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
            {(["close", "missing"] as const)
              .filter((m) => attempt.result.words.some((w) => w.mark === m))
              .map((m) => (
                <li key={m} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={"inline-block size-3 rounded ring-1 " + (m === "close" ? "bg-warning-soft ring-warning" : "bg-danger-soft ring-danger")} />
                  {t(`marks.${m}`)}
                </li>
              ))}
          </ul>
          <p className="border-t border-border pt-3 text-sm text-text-muted">
            {t("heard")}{" "}
            <bdi dir="ltr" lang="de" className="font-bold text-text">
              {attempt.result.heard}
            </bdi>
          </p>
          <p className="text-xs text-text-muted">{t("recognitionNote")}</p>
        </section>
      )}

      {attempt?.kind === "recorded" && speech.recordingUrl && (
        <section className="card space-y-3 p-5" aria-label={t("compareTitle")}>
          <p className="text-sm text-text-muted">{t("judgeAsk")}</p>
          <div className="flex flex-wrap gap-2">
            <SpeakButton text={sentence.de} compact clip={{ src: sentence.src }} />
            <MyVoiceButton url={speech.recordingUrl} />
          </div>
          {attempt.judged === null && (
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              <button type="button" onClick={() => speech.judge(true)} className="pill min-h-11" data-judge="yes">
                <span aria-hidden="true">✓</span> {t("judgeYes")}
              </button>
              <button type="button" onClick={() => speech.judge(false)} className="pill min-h-11" data-judge="no">
                {t("judgeNo")}
              </button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
