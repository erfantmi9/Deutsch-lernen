"use client";

import { useTranslations } from "next-intl";
import type { SpeakMark, SpeakResult } from "@/lib/speakCheck";

const MARK_CLASS: Record<SpeakMark, string> = {
  ok: "text-success",
  close: "bg-warning-soft text-warning",
  missing: "bg-danger-soft text-danger",
};

/** The sentence, word by word, marked as understood / nearly / not understood (with what was heard instead). */
export default function SpeakDiff({ result }: { result: SpeakResult }) {
  const t = useTranslations("Speak.marks");
  return (
    <p dir="ltr" lang="de" className="flex flex-wrap gap-x-1.5 gap-y-2 text-lg font-bold leading-relaxed" data-speak-diff>
      {result.words.map((w, i) => (
        <span key={i} data-mark={w.mark} className={"rounded-lg px-1.5 " + MARK_CLASS[w.mark]}>
          {w.mark !== "ok" && <span className="sr-only">{t(w.mark)}: </span>}
          {w.expected}
          {w.heard !== null && (
            <span className="ms-1 text-sm font-normal opacity-80">
              (<s>{w.heard}</s>)
            </span>
          )}
        </span>
      ))}
    </p>
  );
}
