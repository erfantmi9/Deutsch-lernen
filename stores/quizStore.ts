import { create } from "zustand";
import { persist } from "zustand/middleware";
import { recordActivity } from "./activityStore";
import { ensureSrsHydrated, useSrsStore } from "./srsStore";
import {
  applyArticleAnswer,
  applyDailyAnswer,
  changeTopics,
  dailySetFor,
  inDailySet,
  isNewNounDone,
  pickDailyNoun,
  repeatDaily,
} from "@/lib/articleTraining";
import type { ArcadeMode, DailyOptions, DailySet } from "@/lib/articleTraining";
import { dateKey } from "@/lib/dateKey";
import { cardId } from "@/lib/reviewCards";
import { vocab, vocabById } from "@/lib/vocab";
import type { Article, VocabCategory, VocabEntry } from "@/types/vocab";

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
  /** "today" (default): the day's small set. "all": endless, from every noun. */
  mode: ArcadeMode;
  /** Topics for the day's new nouns; empty = all. */
  topics: VocabCategory[];
  /** The day's set; null until the first visit. */
  daily: DailySet | null;
  /** New nouns finished in a daily set. */
  introducedIds: string[];
  setMode: (mode: ArcadeMode) => void;
  setTopics: (topics: VocabCategory[]) => void;
  /** Makes sure the question on screen belongs to the current mode and day. Leaves an answered one alone. */
  resume: () => void;
  /** Another round of the day's set. */
  practiseMore: () => void;
  answer: (article: Article) => void;
  /** Today's set, made now if there is none yet: for practice outside the arcade (/today). Saves nothing else. */
  todaysSet: () => DailySet;
  /** Records one answer about any noun, like `answer`, without touching the arcade's question. */
  recordAnswer: (wordId: string, article: Article) => void;
  /** The next question. In "today" mode `currentWord` becomes null when the set is done. */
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

type DailyInput = Pick<QuizState, "topics" | "wrongWordIds" | "introducedIds">;
const dailyOptions = ({ topics, wrongWordIds, introducedIds }: DailyInput): DailyOptions => ({
  today: dateKey(),
  nouns: vocab,
  topics,
  wrongWordIds,
  introducedIds,
});

/** The question after `lastId` in the current mode, with today's set (made here on the first visit of the day). */
function nextQuestion(s: QuizState, lastId: string | null): Pick<QuizState, "currentWord" | "lastAnswer" | "daily"> {
  if (s.mode === "all") return { currentWord: pickWord(lastId, s.wrongWordIds), lastAnswer: null, daily: s.daily };
  const daily = dailySetFor(s.daily, dailyOptions(s), Math.random);
  const id = pickDailyNoun(daily, lastId, Math.random);
  return { currentWord: id === null ? null : (vocabById.get(id) ?? null), lastAnswer: null, daily };
}

/** What one answer changes: the score, the mistakes list and, with `inDaily`, the day's set. */
function answered(s: QuizState, wordId: string, correct: boolean, inDaily: boolean) {
  const { score, streak, bestStreak, wrongWordIds, wrongWordHits, introducedIds } = s;
  const daily = inDaily && s.daily ? applyDailyAnswer(s.daily, wordId, correct) : s.daily;
  const introduced = daily !== null && isNewNounDone(daily, wordId) && !introducedIds.includes(wordId);
  return {
    daily,
    introducedIds: introduced ? [...introducedIds, wordId] : introducedIds,
    ...applyArticleAnswer({ score, streak, bestStreak, wrongWordIds, wrongWordHits }, wordId, correct),
  };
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
      mode: "today",
      topics: [],
      daily: null,
      introducedIds: [],

      setMode: (mode) => {
        if (mode === get().mode) return;
        set((s) => ({ mode, ...nextQuestion({ ...s, mode }, s.currentWord?.id ?? null) }));
      },

      setTopics: (topics) =>
        set((s) => {
          const options = dailyOptions({ ...s, topics });
          const daily = changeTopics(dailySetFor(s.daily, options, Math.random), options, Math.random);
          const { currentWord, lastAnswer } = s;
          const keep = s.mode === "all" || (currentWord ? lastAnswer !== null || inDailySet(daily, currentWord.id) : false);
          return { topics, daily, ...(keep ? {} : nextQuestion({ ...s, topics, daily }, null)) };
        }),

      resume: () => {
        const s = get();
        if (s.currentWord && s.lastAnswer?.wordId === s.currentWord.id) return;
        if (s.currentWord && (s.mode === "all" || (s.daily?.date === dateKey() && inDailySet(s.daily, s.currentWord.id)))) return;
        set(nextQuestion(s, null));
      },

      practiseMore: () =>
        set((s) => {
          const options = dailyOptions(s);
          // After midnight this is simply the new day's set.
          const daily = s.daily?.date === options.today ? repeatDaily(s.daily, options) : s.daily;
          return nextQuestion({ ...s, daily }, null);
        }),

      answer: (article) => {
        const { currentWord, lastAnswer, mode } = get();
        if (!currentWord) return;
        if (lastAnswer && lastAnswer.wordId === currentWord.id) return; // already answered

        const correct = article === currentWord.article;
        set((s) => ({
          lastAnswer: { wordId: currentWord.id, chosen: article, correct },
          ...answered(s, currentWord.id, correct, mode === "today"),
        }));
        if (!correct) void addToReview(currentWord.id);
        recordActivity();
      },

      todaysSet: () => {
        const daily = dailySetFor(get().daily, dailyOptions(get()), Math.random);
        if (daily !== get().daily) set({ daily });
        return daily;
      },

      recordAnswer: (wordId, article) => {
        const word = vocabById.get(wordId);
        if (!word) return;
        const correct = article === word.article;
        set((s) => answered(s, wordId, correct, true));
        if (!correct) void addToReview(wordId);
        recordActivity();
      },

      next: () => set((s) => nextQuestion(s, s.currentWord?.id ?? null)),

      reset: () =>
        set((s) => {
          const zero = { score: 0, streak: 0, bestStreak: 0, wrongWordIds: [], wrongWordHits: {}, introducedIds: [] };
          // The day keeps its new nouns, from the start.
          const daily: DailySet | null = s.daily && { date: s.daily.date, newIds: s.daily.newIds, mistakeIds: [], hits: {} };
          return { ...zero, ...nextQuestion({ ...s, ...zero, daily }, s.currentWord?.id ?? null) };
        }),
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
        mode: s.mode,
        topics: s.topics,
        daily: s.daily,
        introducedIds: s.introducedIds,
      }),
    },
  ),
);
