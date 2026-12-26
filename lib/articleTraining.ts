/** Rules of the der/die/das training (arcade and review). Pure: the random source and the day are passed in. */

import type { Article, VocabCategory, VocabEntry } from "../types/vocab";
import type { DateKey } from "./dateKey";
import { shuffled } from "./shuffle";
import type { Rng } from "./shuffle";
import type { Grade } from "./srs";

/** Right answers that take a noun off the mistakes list (a wrong answer starts the count again). */
export const MISTAKE_CLEAR = 3;

export interface ArticleStats {
  score: number;
  streak: number;
  bestStreak: number;
  /** The mistakes list: nouns answered wrongly, until they are answered right MISTAKE_CLEAR times. */
  wrongWordIds: string[];
  /** Right answers so far, for nouns on the mistakes list. */
  wrongWordHits: Record<string, number>;
}

/** One answer in the arcade (the same pattern as applyResult in lib/verbDrill.ts). */
export function applyArticleAnswer(stats: ArticleStats, wordId: string, correct: boolean): ArticleStats {
  const streak = correct ? stats.streak + 1 : 0;
  const onList = stats.wrongWordIds.includes(wordId);
  const { [wordId]: hits = 0, ...otherHits } = stats.wrongWordHits;
  let { wrongWordIds, wrongWordHits } = stats;
  if (!correct) {
    wrongWordIds = onList ? wrongWordIds : [...wrongWordIds, wordId];
    wrongWordHits = { ...otherHits, [wordId]: 0 };
  } else if (onList) {
    const next = hits + 1;
    if (next >= MISTAKE_CLEAR) {
      wrongWordIds = wrongWordIds.filter((id) => id !== wordId);
      wrongWordHits = otherHits;
    } else wrongWordHits = { ...otherHits, [wordId]: next };
  }
  return {
    score: correct ? stats.score + 1 : stats.score,
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
    wrongWordIds,
    wrongWordHits,
  };
}

export type ArcadeMode = "today" | "all";

/** New nouns in a day's set. */
export const NEW_PER_DAY = 5;
/** Nouns from the mistakes list in a day's set, oldest first; "practise more" adds up to as many again. */
export const MISTAKES_PER_DAY = 10;
/** Right answers (not necessarily in a row) that finish a new noun for the day; a noun from the mistakes list needs one. */
export const NEW_HITS = 2;
export const MISTAKE_HITS = 1;

/** The day's set: saved, so a reload or another page changes nothing about it. */
export interface DailySet {
  /** The local day it was made for. */
  date: DateKey;
  newIds: string[];
  /** The oldest nouns of the mistakes list when the set was made (without the new nouns); the rest wait for the next days. */
  mistakeIds: string[];
  /** Right answers in this round per noun; 0 = answered, but not right yet. */
  hits: Record<string, number>;
  /** The set was finished once: "practise more" repeats its nouns, and new topics wait until tomorrow. */
  finished?: true;
}

export type DailyNoun = Pick<VocabEntry, "id" | "category" | "pluralOnly">;

export interface DailyOptions {
  today: DateKey;
  nouns: readonly DailyNoun[];
  /** Topics for the new nouns; empty = all. */
  topics: readonly VocabCategory[];
  wrongWordIds: readonly string[];
  /** Nouns finished in an earlier set: not new any more. */
  introducedIds: readonly string[];
}

const askable = (nouns: readonly DailyNoun[]) => nouns.filter((n) => !n.pluralOnly);

/** `count` new nouns from the topics. When a topic has no new ones left, nouns from earlier sets fill up. */
function drawNew(count: number, taken: readonly string[], o: DailyOptions, rng: Rng): string[] {
  const inTopics = askable(o.nouns).filter((n) => o.topics.length === 0 || o.topics.includes(n.category));
  const free = inTopics.map((n) => n.id).filter((id) => !taken.includes(id) && !o.wrongWordIds.includes(id));
  const fresh = free.filter((id) => !o.introducedIds.includes(id));
  const known = free.filter((id) => o.introducedIds.includes(id));
  return [...shuffled(fresh, rng), ...shuffled(known, rng)].slice(0, Math.max(0, count));
}

/** The mistakes list, oldest first: only nouns that still exist, can be asked and are not among the new ones. */
function currentMistakes(newIds: readonly string[], o: Pick<DailyOptions, "nouns" | "wrongWordIds">): string[] {
  const ids = new Set(askable(o.nouns).map((n) => n.id));
  return o.wrongWordIds.filter((id) => ids.has(id) && !newIds.includes(id));
}

/** Today's set: the saved one if it is from today (the same object, unless a noun left the dictionary), else a new one. */
export function dailySetFor(saved: DailySet | null, o: DailyOptions, rng: Rng): DailySet {
  if (saved?.date === o.today) {
    const ids = new Set(askable(o.nouns).map((n) => n.id));
    if ([...saved.newIds, ...saved.mistakeIds].every((id) => ids.has(id))) return saved;
    return { ...saved, newIds: saved.newIds.filter((id) => ids.has(id)), mistakeIds: saved.mistakeIds.filter((id) => ids.has(id)) };
  }
  const newIds = drawNew(NEW_PER_DAY, [], o, rng);
  return { date: o.today, newIds, mistakeIds: currentMistakes(newIds, o).slice(0, MISTAKES_PER_DAY), hits: {} };
}

/** New topics, chosen during the day: nouns already answered (and those that fit the topics) stay, the others are swapped. */
export function changeTopics(set: DailySet, o: DailyOptions, rng: Rng): DailySet {
  if (set.finished) return set;
  const category = new Map(o.nouns.map((n) => [n.id, n.category]));
  const keep = set.newIds.filter((id) => id in set.hits || o.topics.length === 0 || o.topics.includes(category.get(id)!));
  if (keep.length === set.newIds.length) return set;
  return { ...set, newIds: [...keep, ...drawNew(set.newIds.length - keep.length, [...keep, ...set.mistakeIds], o, rng)] };
}

const needed = (set: DailySet, id: string): number => (set.newIds.includes(id) ? NEW_HITS : MISTAKE_HITS);
const dailyIds = (set: DailySet): string[] => [...set.newIds, ...set.mistakeIds];

export const inDailySet = (set: DailySet, id: string): boolean => dailyIds(set).includes(id);

/** Nouns of the set that still need right answers. */
export const dailyOpen = (set: DailySet): string[] => dailyIds(set).filter((id) => (set.hits[id] ?? 0) < needed(set, id));

export const isNewNounDone = (set: DailySet, id: string): boolean => set.newIds.includes(id) && (set.hits[id] ?? 0) >= NEW_HITS;

/** One answer in the set. A mistake takes no right answers away: the two need not be in a row. */
export function applyDailyAnswer(set: DailySet, id: string, correct: boolean): DailySet {
  if (!inDailySet(set, id)) return set;
  const next: DailySet = { ...set, hits: { ...set.hits, [id]: (set.hits[id] ?? 0) + (correct ? 1 : 0) } };
  return dailyOpen(next).length === 0 ? { ...next, finished: true } : next;
}

/** The next noun to ask, or null when the set is done. Never the last one again while the set has another noun. */
export function pickDailyNoun(set: DailySet, lastId: string | null, rng: Rng): string | null {
  const open = dailyOpen(set);
  if (open.length === 0) return null;
  const other = (ids: string[]) => ids.filter((id) => id !== lastId);
  // Only the noun just asked is open: another one comes in between, or the second answer would only repeat the first.
  const pool = [other(open), other(dailyIds(set)), open].find((ids) => ids.length > 0)!;
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

/** "Practise more": the day's nouns once more (without mistakes cleared meanwhile), and the next mistakes from the list. */
export function repeatDaily(set: DailySet, o: Pick<DailyOptions, "nouns" | "wrongWordIds">): DailySet {
  const mistakes = currentMistakes(set.newIds, o);
  const kept = mistakes.filter((id) => set.mistakeIds.includes(id));
  const further = mistakes.filter((id) => !set.mistakeIds.includes(id)).slice(0, MISTAKES_PER_DAY);
  return { ...set, mistakeIds: [...kept, ...further], hits: {} };
}

/** Right answers given and needed in this round, for the progress bar. */
export function dailyProgress(set: DailySet): { done: number; total: number } {
  const ids = dailyIds(set);
  return {
    done: ids.reduce((n, id) => n + Math.min(set.hits[id] ?? 0, needed(set, id)), 0),
    total: ids.reduce((n, id) => n + needed(set, id), 0),
  };
}

/**
 * Review: which grades a card allows. A card with an `article` asks for it first; choosing the wrong one means the noun
 * is not known yet, so only again and hard are left.
 */
export function gradeAllowed(grade: Grade, chosen: Article | null, article: Article | undefined): boolean {
  if (!article) return true;
  if (chosen === null) return false;
  return chosen === article || grade === "again" || grade === "hard";
}
