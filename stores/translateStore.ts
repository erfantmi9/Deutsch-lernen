import { create } from "zustand";
import { persist } from "zustand/middleware";
import { recordActivity } from "./activityStore";

export interface TranslateLessonResult {
  /** Best average score (1 to 10) of a finished round. */
  best: number;
  /** Rounds finished. */
  rounds: number;
}

interface TranslateState {
  results: Record<string, TranslateLessonResult>;
  /** One checked passage (for the daily activity). */
  recordPassage: () => void;
  /** A finished round of a lesson with its average score. */
  recordRound: (lessonId: string, score: number) => void;
  reset: () => void;
}

export const useTranslateStore = create<TranslateState>()(
  persist(
    (set, get) => ({
      results: {},
      recordPassage: () => recordActivity(),
      recordRound: (lessonId, score) => {
        const prev = get().results[lessonId];
        set({
          results: {
            ...get().results,
            [lessonId]: { best: Math.max(prev?.best ?? 0, score), rounds: (prev?.rounds ?? 0) + 1 },
          },
        });
      },
      reset: () => set({ results: {} }),
    }),
    {
      name: "deutsch-learner:translate",
      version: 1,
      skipHydration: true, // call useTranslateStore.persist.rehydrate() on the client after mount
      partialize: (s) => ({ results: s.results }),
    },
  ),
);
