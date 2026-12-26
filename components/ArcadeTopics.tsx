"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { NEW_PER_DAY } from "@/lib/articleTraining";
import { getTopic, topicLabelKey } from "@/lib/vocabTopics";
import { useQuizStore } from "@/stores/quizStore";
import { VOCAB_CATEGORIES } from "@/types/vocab";
import type { VocabCategory } from "@/types/vocab";
import ResponsiveSheet from "./ui/ResponsiveSheet";

/**
 * Topics for the day's new nouns: a button with the current choice, and a sheet with every noun topic. The choice is
 * applied when the sheet closes, so picking several topics changes the day's nouns once.
 */
export default function ArcadeTopics({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("Arcade");
  const tVocab = useTranslations("Vocabulary");
  const topics = useQuizStore((s) => s.topics);
  const setTopics = useQuizStore((s) => s.setTopics);
  const [draft, setDraft] = useState<readonly VocabCategory[]>([]);

  const name = (id: VocabCategory) => tVocab(topicLabelKey(getTopic(id)!));
  const current = topics.length === 0 ? t("topicsAll") : topics.length === 1 ? name(topics[0]) : t("topicsCount", { count: topics.length });

  const close = () => {
    onOpenChange(false);
    const next = VOCAB_CATEGORIES.filter((id) => draft.includes(id));
    const chosen = next.length === VOCAB_CATEGORIES.length ? [] : next;
    if (chosen.join() !== topics.join()) setTopics(chosen);
  };

  return (
    <>
      <button
        type="button"
        data-arcade-topics
        aria-haspopup="dialog"
        onClick={() => {
          setDraft(topics);
          onOpenChange(true);
        }}
        className="pill max-w-full gap-1.5"
      >
        {t("topicsLabel")} <span className="truncate text-text">{current}</span>
      </button>
      <ResponsiveSheet
        open={open}
        onClose={close}
        title={t("topicsTitle")}
        footer={
          <button type="button" onClick={close} className="btn btn-primary w-full">
            {t("topicsDone")}
          </button>
        }
      >
        <p className="mb-1 text-sm">{t("todayHint", { count: NEW_PER_DAY })}</p>
        <p className="mb-3 text-sm text-text-muted">{t("topicsHint")}</p>
        <div role="group" aria-label={t("topicsTitle")} className="flex flex-wrap gap-2">
          <button type="button" data-topic="all" aria-pressed={draft.length === 0} onClick={() => setDraft([])} className="pill">
            {t("topicsAll")}
          </button>
          {VOCAB_CATEGORIES.map((id) => (
            <button
              key={id}
              type="button"
              data-topic={id}
              aria-pressed={draft.includes(id)}
              onClick={() => setDraft((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]))}
              className="pill"
            >
              {name(id)}
            </button>
          ))}
        </div>
      </ResponsiveSheet>
    </>
  );
}
