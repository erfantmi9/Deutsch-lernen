import { create } from "zustand";
import { persist } from "zustand/middleware";
import { recordActivity } from "./activityStore";
import { ensureSrsHydrated, useSrsStore } from "./srsStore";
import { applyArticleAnswer } from "@/lib/articleTraining";
import { cardId } from "@/lib/reviewCards";
import { vocab } from "@/lib/vocab";
import type { Article, VocabEntry } from "@/types/vocab";

/** Plural-only nouns always take the plural "die", so asking for their gender would teach the wrong thing. */
const quizVocab = vocab.filter((w) => !w.pluralOnly);

export interface LastAnswer {
  wordId: string;
  chosen: Article;
  correct: boolean;
}

interface QuizState {
  currentWord: VocabEntry | null;
  score: number;
  streak: number;
  bestStreak: number;
  lastAnswer: LastAnswer | null;
  /** The mistakes list: nouns answered wrongly, until they are answered right MISTAKE_CLEAR times. */
  wrongWordIds: string[];
  /** Right answers so far, for nouns on the mistakes list. */
  wrongWordHits: Record<string, number>;
  /** User setting: move on by itself ~1s after a correct answer. Persisted, default on. */
  autoAdvance: boolean;
  setAutoAdvance: (on: boolean) => void;
  answer: (article: Article) => void;
  next: () => void;
  reset: () => void;
}

const WRONG_WEIGHT = 4;

/** A missed noun joins the review deck. The saved deck loads first, so it is never overwritten; a card already in it stays as it is. */
async function addToReview(wordId: string) {
  await ensureSrsHydrated();
  useSrsStore.getState().addCards([cardId("noun", wordId)]);
}

/** Weighted random pick. Words answered wrongly are WRONG_WEIGHT times likelier. Never repeats `excludeId`. */
export function pickWord(
  excludeId: string | null,
  wrongIds: readonly string[],
  rng: () => number = Math.random,
): VocabEntry {
  const pool = quizVocab.length > 1 ? quizVocab.filter((w) => w.id !== excludeId) : quizVocab;
  const weights = pool.map((w) => (wrongIds.includes(w.id) ? WRONG_WEIGHT : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export const useQuizStore = create<QuizState>()(
  persist(
    (set, get) => ({
      currentWord: null,
      score: 0,
      streak: 0,
      bestStreak: 0,
      lastAnswer: null,
      wrongWordIds: [],
      wrongWordHits: {},
      autoAdvance: true,
      setAutoAdvance: (on) => set({ autoAdvance: on }),

      answer: (article) => {
        const { currentWord, lastAnswer, streak, bestStreak, score, wrongWordIds, wrongWordHits } = get();
        if (!currentWord) return;
        if (lastAnswer && lastAnswer.wordId === currentWord.id) return; // already answered

        const correct = article === currentWord.article;
        set({
          lastAnswer: { wordId: currentWord.id, chosen: article, correct },
          ...applyArticleAnswer({ score, streak, bestStreak, wrongWordIds, wrongWordHits }, currentWord.id, correct),
        });
        if (!correct) void addToReview(currentWord.id);
        recordActivity();
      },

      next: () => {
        const { currentWord, wrongWordIds } = get();
        set({
          currentWord: pickWord(currentWord?.id ?? null, wrongWordIds),
          lastAnswer: null,
        });
      },

      reset: () => {
        set({
          score: 0,
          streak: 0,
          bestStreak: 0,
          wrongWordIds: [],
          wrongWordHits: {},
          lastAnswer: null,
          currentWord: pickWord(get().currentWord?.id ?? null, []),
        });
      },
    }),
    {
      name: "deutsch-learner:quiz",
      version: 1,
      skipHydration: true, // call useQuizStore.persist.rehydrate() on the client after mount
      partialize: (s) => ({
        score: s.score,
        streak: s.streak,
        bestStreak: s.bestStreak,
        wrongWordIds: s.wrongWordIds,
        wrongWordHits: s.wrongWordHits,
        autoAdvance: s.autoAdvance,
      }),
    },
  ),
);
