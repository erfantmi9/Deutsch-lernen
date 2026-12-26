"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { ArcadeMode } from "@/lib/articleTraining";
import { useQuizStore } from "@/stores/quizStore";

const MODES: readonly ArcadeMode[] = ["today", "all"];

/** "Today" (the day's small set) or "All words" (endless), next to the page title. */
export default function ArcadeModeSwitch() {
  const t = useTranslations("Arcade");
  const mode = useQuizStore((s) => s.mode);
  const setMode = useQuizStore((s) => s.setMode);
  // Off until ArticleQuiz has loaded the saved state: changing the store before that would overwrite it.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (useQuizStore.persist.hasHydrated()) setReady(true);
    return useQuizStore.persist.onFinishHydration(() => setReady(true));
  }, []);

  return (
    <div role="radiogroup" aria-label={t("mode")} className="flex shrink-0 rounded-full border border-border bg-surface-2">
      {MODES.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={ready && mode === m}
          disabled={!ready}
          data-arcade-mode={m}
          onClick={() => setMode(m)}
          className="pill whitespace-nowrap border-transparent bg-transparent px-3 sm:px-4"
        >
          {t(`modes.${m}`)}
        </button>
      ))}
    </div>
  );
}
