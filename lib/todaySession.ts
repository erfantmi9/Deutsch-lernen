/**
 * The daily session of /today: which questions, in which order, and where the learner is. Pure: the content, the saved
 * progress and the random source are passed in. A session holds ids only, so it is small to save and sync.
 */

import { dailyOpen } from "./articleTraining";
import type { DailySet } from "./articleTraining";
import type { DateKey } from "./dateKey";
import { buildPracticeQueue } from "./grammarLogic";
import type { GrammarStats } from "./grammarLogic";
import { shuffled } from "./shuffle";
import type { Rng } from "./shuffle";
import { earlierUnits } from "./unitProgress";
import { UNIT_NUMBERS } from "../types/course";
import type { GrammarExercise } from "../types/grammar";

export type TodayPart = "review" | "articles" | "unit" | "earlier" | "dialogue";
export type TodayKind = "review" | "article" | "grammar" | "word" | "sentence";

/** The session in order. `size` is the most a slot can hold. */
export const TODAY_SLOTS = [
  { part: "review", kind: "review", size: 10 },
  { part: "articles", kind: "article", size: 5 },
  { part: "unit", kind: "grammar", size: 5 },
  { part: "unit", kind: "word", size: 5 },
  { part: "earlier", kind: "grammar", size: 3 },
  { part: "earlier", kind: "word", size: 3 },
  { part: "dialogue", kind: "sentence", size: 3 },
] as const satisfies readonly { part: TodayPart; kind: TodayKind; size: number }[];
type Slot = (typeof TODAY_SLOTS)[number];

export interface TodayQuestion {
  part: TodayPart;
  kind: TodayKind;
  /** Review card, noun, grammar exercise, review card (word) or dictation sentence (`d:<dialogue>:<line>`). */
  id: string;
  /** The unit it comes from; null for review cards and articles. */
  unit: number | null;
}

export interface TodaySession {
  /** The local day it was made for. */
  date: DateKey;
  /** null: all units mixed, once every unit is completed. */
  unit: number | null;
  questions: TodayQuestion[];
  /** The first `answered` questions are done. */
  answered: number;
  /** It was finished and counted. */
  finished?: true;
}

/** What a unit offers, as ids. */
export interface UnitPool {
  exercises: readonly GrammarExercise[];
  wordIds: readonly string[];
  sentenceIds: readonly string[];
}

export interface TodayInput {
  today: DateKey;
  /** The unit to practise; null = all of them. */
  unit: number | null;
  completed: readonly number[];
  /** Cards waiting for review, most urgent first. */
  dueIds: readonly string[];
  /** Can this card still be reviewed today? (It may have been answered on /review, or removed, since the session began.) */
  isDue: (cardId: string) => boolean;
  daily: DailySet;
  pools: ReadonlyMap<number, UnitPool>;
  grammar: Pick<GrammarStats, "results" | "wrongIds">;
  /** Words that do not stick yet: asked first. */
  missedWordIds: readonly string[];
  /** Sentences already said well. */
  spokenIds: readonly string[];
}

const inSlot = (slot: Slot) => (q: TodayQuestion) => q.part === slot.part && q.kind === slot.kind;

/** The units a slot takes its questions from; null for cards and articles, which belong to none. */
function slotUnits(slot: Slot, { unit, completed }: Pick<TodayInput, "unit" | "completed">): readonly number[] | null {
  if (slot.part === "review" || slot.part === "articles") return null;
  return slot.part === "earlier" ? earlierUnits(unit, completed) : unit === null ? UNIT_NUMBERS : [unit];
}

/** The ids in `first` before the others; the order is kept otherwise. */
function putFirst(ids: readonly string[], first: ReadonlySet<string>): string[] {
  return [...ids.filter((id) => first.has(id)), ...ids.filter((id) => !first.has(id))];
}

/** Ids for a slot, best first. */
function candidates(slot: Slot, pools: readonly UnitPool[], input: TodayInput, rng: Rng): string[] {
  const idsOf = (pick: (p: UnitPool) => readonly string[]) => [...new Set(pools.flatMap(pick))];
  switch (slot.kind) {
    case "review":
      return [...input.dueIds];
    case "article":
      // Still open nouns first (new ones before mistakes); once the set is done, its nouns again.
      return [...new Set([...dailyOpen(input.daily), ...input.daily.newIds, ...input.daily.mistakeIds])];
    case "grammar": {
      const exercises = new Map(pools.flatMap((p) => p.exercises).map((e) => [e.id, e]));
      return buildPracticeQueue([...exercises.values()], input.grammar, rng).map((e) => e.id);
    }
    case "word":
      return putFirst(shuffled(idsOf((p) => p.wordIds), rng), new Set(input.missedWordIds));
    case "sentence": {
      const said = new Set(input.spokenIds);
      const ids = shuffled(idsOf((p) => p.sentenceIds), rng);
      return putFirst(ids, new Set(ids.filter((id) => !said.has(id))));
    }
  }
}

const holds = (pool: UnitPool | undefined, kind: TodayKind, id: string): boolean => {
  if (kind === "grammar") return pool?.exercises.some((e) => e.id === id) ?? false;
  return (kind === "word" ? pool?.wordIds : pool?.sentenceIds)?.includes(id) ?? false;
};

/**
 * Fills the slots around `kept` (already answered) and `open` (planned, still wanted). Nothing is asked twice. Without
 * `moreCards` no review card is added: a session under way gets no cards that became due after it began.
 */
function fill(kept: readonly TodayQuestion[], open: readonly TodayQuestion[], moreCards: boolean, input: TodayInput, rng: Rng): TodayQuestion[] {
  const key = (kind: TodayKind, id: string) => `${kind}:${id}`;
  const used = new Set([...kept, ...open].map((q) => key(q.kind, q.id)));
  const rest = TODAY_SLOTS.flatMap((slot) => {
    const units = slotUnits(slot, input);
    const planned = open.filter(inSlot(slot));
    if (slot.kind === "review" && !moreCards) return planned;
    const missing = slot.size - kept.filter(inSlot(slot)).length - planned.length;
    if (missing <= 0) return planned;
    const pools = (units ?? []).map((n) => input.pools.get(n)).filter((p) => p !== undefined);
    const free = candidates(slot, pools, input, rng).filter((id) => !used.has(key(slot.kind, id)));
    // A word that is also a review card of this session only when there is no other.
    const fresh = (slot.kind === "word" ? putFirst(free, new Set(free.filter((id) => !used.has(key("review", id))))) : free).slice(0, missing);
    fresh.forEach((id) => used.add(key(slot.kind, id)));
    const unitOf = (id: string) => units?.find((n) => holds(input.pools.get(n), slot.kind, id)) ?? null;
    return [...planned, ...fresh.map((id) => ({ part: slot.part, kind: slot.kind, id, unit: unitOf(id) }))];
  });
  return [...kept, ...rest];
}

export function buildSession(input: TodayInput, rng: Rng): TodaySession {
  return { date: input.today, unit: input.unit, questions: fill([], [], true, input, rng), answered: 0 };
}

/** The skip test ("I know this"): TEST_SIZE questions of one unit, half grammar and half words; TEST_PASS right complete it. */
export const TEST_SIZE = 10;
export const TEST_PASS = 8;

export function buildSkipTest(unit: number, today: DateKey, pools: TodayInput["pools"], rng: Rng): TodaySession {
  const pool = pools.get(unit)!;
  const pick = (kind: TodayKind, ids: readonly string[]) =>
    shuffled([...new Set(ids)], rng).slice(0, TEST_SIZE / 2).map((id): TodayQuestion => ({ part: "unit", kind, id, unit }));
  return { date: today, unit, questions: [...pick("grammar", pool.exercises.map((e) => e.id)), ...pick("word", pool.wordIds)], answered: 0 };
}

/** Can a planned question still be asked? */
function askable(q: TodayQuestion, input: TodayInput): boolean {
  if (q.kind === "review") return input.isDue(q.id);
  if (q.kind === "article") return [...input.daily.newIds, ...input.daily.mistakeIds].includes(q.id);
  return q.unit !== null && holds(input.pools.get(q.unit), q.kind, q.id);
}

/**
 * The session to show now: the saved one while it is from today (the same object if nothing changed), else a new one.
 * Answered questions always stay. When the current unit changed meanwhile (skip test, another device), only the
 * unanswered questions of the old one are replaced; a finished session stays as it is.
 */
export function sessionFor(saved: TodaySession | null, input: TodayInput, rng: Rng): TodaySession {
  if (saved?.date !== input.today) return buildSession(input, rng);
  if (isDone(saved)) return saved;
  const kept = saved.questions.slice(0, saved.answered);
  const open = saved.questions.slice(saved.answered);
  const wanted = open.filter((q) => {
    const slot = TODAY_SLOTS.find((s) => inSlot(s)(q))!;
    const units = slotUnits(slot, input);
    return (units === null || (q.unit !== null && units.includes(q.unit))) && askable(q, input);
  });
  if (wanted.length === open.length && saved.unit === input.unit) return saved;
  return { ...saved, unit: input.unit, questions: fill(kept, wanted, false, input, rng) };
}

export const currentQuestion = (s: TodaySession): TodayQuestion | null => s.questions[s.answered] ?? null;
export const isDone = (s: TodaySession): boolean => s.answered >= s.questions.length;

/** The current question was answered. */
export const advance = (s: TodaySession): TodaySession => (isDone(s) ? s : { ...s, answered: s.answered + 1 });

/** For the home page: where today's session is. */
export function todayState(s: TodaySession | null, today: DateKey): "new" | "started" | "done" {
  if (s?.date !== today || s.answered === 0) return "new";
  return isDone(s) ? "done" : "started";
}
