import { create } from "zustand";
import { persist } from "zustand/middleware";
import { recordActivity } from "./activityStore";
import { applyResult } from "@/lib/verbDrill";
import type { DrillMode } from "@/lib/verbDrill";

interface VerbState {
  score: number;
  streak: number;
  bestStreak: number;
  wrongVerbIds: string[];
  reviewHits: Record<string, number>;
  mode: DrillMode;
  /** Verb packs (lib/verbPacks.ts) completed with a good round; kept by "reset", which only clears the drill score. */
  completedPacks: string[];
  completePack: (packId: string) => void;
  /** Packs whose table was filled in to the end (right or wrong): the first of a pack's two steps. */
  tablesDone: string[];
  completeTable: (packId: string) => void;
  setMode: (mode: DrillMode) => void;
  recordResult: (verbId: string, correct: boolean) => void;
  reset: () => void;
}

export const useVerbStore = create<VerbState>()(
  persist(
    (set, get) => ({
      score: 0,
      streak: 0,
      bestStreak: 0,
      wrongVerbIds: [],
      reviewHits: {},
      mode: "present",
      completedPacks: [],
      tablesDone: [],

      completePack: (packId) => {
        const { completedPacks } = get();
        if (!completedPacks.includes(packId)) set({ completedPacks: [...completedPacks, packId] });
      },

      completeTable: (packId) => {
        const { tablesDone } = get();
        if (!tablesDone.includes(packId)) set({ tablesDone: [...tablesDone, packId] });
      },

      setMode: (mode) => set({ mode }),

      recordResult: (verbId, correct) => {
        const { score, streak, bestStreak, wrongVerbIds, reviewHits } = get();
        set(applyResult({ score, streak, bestStreak, wrongVerbIds, reviewHits }, verbId, correct));
        recordActivity();
      },

      reset: () => set({ score: 0, streak: 0, bestStreak: 0, wrongVerbIds: [], reviewHits: {} }),
    }),
    {
      name: "deutsch-learner:verbs",
      version: 1,
      skipHydration: true, // call useVerbStore.persist.rehydrate() on the client after mount
      partialize: (s) => ({
        score: s.score,
        streak: s.streak,
        bestStreak: s.bestStreak,
        wrongVerbIds: s.wrongVerbIds,
        reviewHits: s.reviewHits,
        mode: s.mode,
        completedPacks: s.completedPacks,
        tablesDone: s.tablesDone,
      }),
    },
  ),
);
