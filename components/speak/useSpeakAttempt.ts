"use client";

import { useEffect, useState } from "react";
import { checkSpeech } from "@/lib/speakCheck";
import type { SpeakResult } from "@/lib/speakCheck";
import { stopSpeaking } from "@/lib/speech";
import { useRecorder } from "./useRecorder";
import { useSpeechRecognition } from "./useSpeechRecognition";
import type { RecognitionProblem } from "./useSpeechRecognition";

/** check: speech recognition compares what was understood with the sentence. record: the learner hears themselves and judges. */
export type SpeakMode = "check" | "record";

/** One attempt at the current sentence. */
export type Attempt =
  | { kind: "checked"; result: SpeakResult }
  | { kind: "nothing" }
  | { kind: "problem"; problem: RecognitionProblem | "micRefused" }
  | { kind: "recorded"; judged: boolean | null };

/**
 * Saying one sentence: through speech recognition, or recorded and judged by the learner. Shared by the speaking drill
 * and /today. `onScore` gets every scored attempt (0 to 1), `onJudged` runs after the learner judged a recording.
 */
export function useSpeakAttempt({
  sentence,
  onScore,
  onJudged,
}: {
  /** The German sentence to say; null while there is none. */
  sentence: string | null;
  onScore: (score: number, passed: boolean) => void;
  onJudged: () => void;
}) {
  const recognition = useSpeechRecognition();
  const recorder = useRecorder();
  const known = recognition.supported !== null && recorder.supported !== null;
  const canCheck = recognition.supported === true;
  const canRecord = recorder.supported === true;
  const [chosenMode, setChosenMode] = useState<SpeakMode | null>(null);
  const mode: SpeakMode | null = chosenMode ?? (canCheck ? "check" : canRecord ? "record" : null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const busy = recognition.listening || recorder.recording;

  const listen = () => {
    if (sentence === null || busy) return;
    stopSpeaking();
    const de = sentence;
    recognition.start(
      (alternatives) => {
        const result = checkSpeech(de, alternatives);
        if (!result) {
          setAttempt({ kind: "nothing" });
          return;
        }
        setAttempt({ kind: "checked", result });
        onScore(result.score, result.passed);
      },
      (problem) => setAttempt({ kind: "problem", problem }),
    );
  };

  const record = async () => {
    if (sentence === null || busy) return;
    stopSpeaking();
    setAttempt(null);
    if (!(await recorder.start())) setAttempt({ kind: "problem", problem: "micRefused" });
  };

  // A finished recording waits for the learner's verdict.
  useEffect(() => {
    if (recorder.url) setAttempt({ kind: "recorded", judged: null });
  }, [recorder.url]);

  const judge = (passed: boolean) => {
    setAttempt({ kind: "recorded", judged: passed });
    onScore(passed ? 1 : 0, passed);
    onJudged();
  };

  /** Forgets the attempt (the next sentence). */
  const clear = () => {
    recorder.clear();
    setAttempt(null);
  };

  return {
    /** Whether the browser can listen or record is known (after mount). */
    known,
    canCheck,
    canRecord,
    /** null: no way to hear the learner (or not known yet). */
    mode,
    pickMode: (m: SpeakMode) => {
      if (busy) return;
      setChosenMode(m);
      clear();
    },
    busy,
    listening: recognition.listening,
    recording: recorder.recording,
    interim: recognition.interim,
    recordingUrl: recorder.url,
    attempt,
    /** Listens or records, whichever the mode is. */
    say: mode === "record" ? record : listen,
    stop: () => (recognition.listening ? recognition.stop() : recorder.stop()),
    judge,
    clear,
    /** Stops everything and forgets the attempt. */
    reset: () => {
      recognition.stop();
      recorder.stop();
      clear();
    },
  };
}

export type SpeakAttemptApi = ReturnType<typeof useSpeakAttempt>;
