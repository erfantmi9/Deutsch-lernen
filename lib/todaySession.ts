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
import { COURSE_LESSONS } from "../types/course";
import type { GrammarExercise } from "../types/grammar";

export type TodayPart = "review" | "articles" | "lesson" | "earlier" | "dialogue";
export type TodayKind = "review" | "article" | "grammar" | "word" | "sentence";

/** The session in order. `size` is the most a slot can hold. */
export const TODAY_SLOTS = [
  { part: "review", kind: "review", size: 10 },
  { part: "articles", kind: "article", size: 5 },
  { part: "lesson", kind: "grammar", size: 5 },
  { part: "lesson", kind: "word", size: 5 },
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
  /** The class lesson it comes from; null for review cards and articles. */
  lesson: number | null;
}

export interface TodaySession {
  /** The local day it was made for. */
  date: DateKey;
  lesson: number;
  /** The earlier lesson that is repeated; null in lesson 1. */
  earlier: number | null;
  questions: TodayQuestion[];
  /** The first `answered` questions are done. */
  answered: number;
  /** It was finished and counted for its lessons. */
  finished?: true;
}

/** Sessions finished per class lesson. */
export type FinishedCounts = Readonly<Record<string, number>>;

/** What a class lesson offers, as ids. */
export interface LessonPool {
  exercises: readonly GrammarExercise[];
  wordIds: readonly string[];
  sentenceIds: readonly string[];
}

export interface TodayInput {
  today: DateKey;
  lesson: number;
  earlier: number | null;
  /** Cards waiting for review, most urgent first. */
  dueIds: readonly string[];
  /** Can this card still be reviewed today? (It may have been answered on /review, or removed, since the session began.) */
  isDue: (cardId: string) => boolean;
  daily: DailySet;
  pools: ReadonlyMap<number, LessonPool>;
  grammar: Pick<GrammarStats, "results" | "wrongIds">;
  /** Sentences already said well. */
  spokenIds: readonly string[];
}

export const isLessonNumber = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= COURSE_LESSONS;

/** A lesson is repeated until it has this many finished sessions. */
export const REPEATS = 3;

/**
 * The earlier lesson to repeat: the learner's choice while it is earlier than the class, else the first one with fewer
 * than REPEATS finished sessions, else the one with the fewest. null in lesson 1.
 */
export function earlierLesson(lesson: number, finished: FinishedCounts, choice: number | null): number | null {
  if (lesson <= 1) return null;
  if (choice !== null && choice >= 1 && choice < lesson) return choice;
  const count = (n: number) => finished[n] ?? 0;
  const before = Array.from({ length: lesson - 1 }, (_, i) => i + 1);
  return before.find((n) => count(n) < REPEATS) ?? before.reduce((best, n) => (count(n) < count(best) ? n : best));
}

const inSlot = (slot: Slot) => (q: TodayQuestion) => q.part === slot.part && q.kind === slot.kind;

/** Where a slot takes its questions from: a class lesson, null for none needed, undefined when the slot stays empty. */
function slotLesson(slot: Slot, input: Pick<TodayInput, "lesson" | "earlier">): number | null | undefined {
  if (slot.part === "review" || slot.part === "articles") return null;
  return slot.part === "earlier" ? (input.earlier ?? undefined) : input.lesson;
}

/** Ids for a slot, best first. */
function candidates(slot: Slot, lesson: number | null, input: TodayInput, rng: Rng): string[] {
  const pool = lesson === null ? undefined : input.pools.get(lesson);
  switch (slot.kind) {
    case "review":
      return [...input.dueIds];
    case "article":
      // Still open nouns first (new ones before mistakes); once the set is done, its nouns again.
      return [...new Set([...dailyOpen(input.daily), ...input.daily.newIds, ...input.daily.mistakeIds])];
    case "grammar":
      return buildPracticeQueue(pool?.exercises ?? [], input.grammar, rng).map((e) => e.id);
    case "word":
      return shuffled(pool?.wordIds ?? [], rng);
    case "sentence": {
      const said = new Set(input.spokenIds);
      const mixed = shuffled(pool?.sentenceIds ?? [], rng);
      return [...mixed.filter((id) => !said.has(id)), ...mixed.filter((id) => said.has(id))];
    }
  }
}

/**
 * Fills the slots around `kept` (already answered) and `open` (planned, still wanted). Nothing is asked twice. Without
 * `moreCards` no review card is added: a session under way gets no cards that became due after it began.
 */
function fill(kept: readonly TodayQuestion[], open: readonly TodayQuestion[], moreCards: boolean, input: TodayInput, rng: Rng): TodayQuestion[] {
  const key = (kind: TodayKind, id: string) => `${kind}:${id}`;
  const used = new Set([...kept, ...open].map((q) => key(q.kind, q.id)));
  const rest = TODAY_SLOTS.flatMap((slot) => {
    const lesson = slotLesson(slot, input);
    const planned = open.filter(inSlot(slot));
    if (lesson === undefined || (slot.kind === "review" && !moreCards)) return planned;
    const missing = slot.size - kept.filter(inSlot(slot)).length - planned.length;
    if (missing <= 0) return planned;
    const fresh = candidates(slot, lesson, input, rng)
      .filter((id) => !used.has(key(slot.kind, id)))
      .slice(0, missing);
    fresh.forEach((id) => used.add(key(slot.kind, id)));
    return [...planned, ...fresh.map((id) => ({ part: slot.part, kind: slot.kind, id, lesson }))];
  });
  return [...kept, ...rest];
}

export function buildSession(input: TodayInput, rng: Rng): TodaySession {
  return { date: input.today, lesson: input.lesson, earlier: input.earlier, questions: fill([], [], true, input, rng), answered: 0 };
}

/** Can a planned question still be asked? */
function askable(q: TodayQuestion, input: TodayInput): boolean {
  const pool = q.lesson === null ? undefined : input.pools.get(q.lesson);
  switch (q.kind) {
    case "review":
      return input.isDue(q.id);
    case "article":
      return [...input.daily.newIds, ...input.daily.mistakeIds].includes(q.id);
    case "grammar":
      return pool?.exercises.some((e) => e.id === q.id) ?? false;
    case "word":
      return pool?.wordIds.includes(q.id) ?? false;
    case "sentence":
      return pool?.sentenceIds.includes(q.id) ?? false;
  }
}

/**
 * The session to show now: the saved one while it is from today (the same object if nothing changed), else a new one.
 * Answered questions always stay. When the class lesson or the earlier lesson was changed meanwhile, only the
 * unanswered questions of that lesson are replaced; a finished session stays as it is.
 */
export function sessionFor(saved: TodaySession | null, input: TodayInput, rng: Rng): TodaySession {
  if (saved?.date !== input.today) return buildSession(input, rng);
  if (isDone(saved)) return saved;
  const kept = saved.questions.slice(0, saved.answered);
  const open = saved.questions.slice(saved.answered);
  const wanted = open.filter((q) => {
    const slot = TODAY_SLOTS.find((s) => inSlot(s)(q))!;
    return slotLesson(slot, input) === q.lesson && askable(q, input);
  });
  if (wanted.length === open.length && saved.lesson === input.lesson && saved.earlier === input.earlier) return saved;
  const questions = fill(kept, wanted, false, input, rng);
  return { ...saved, lesson: input.lesson, earlier: input.earlier, questions };
}

export const currentQuestion = (s: TodaySession): TodayQuestion | null => s.questions[s.answered] ?? null;
export const isDone = (s: TodaySession): boolean => s.answered >= s.questions.length;

/** The current question was answered. */
export const advance = (s: TodaySession): TodaySession => (isDone(s) ? s : { ...s, answered: s.answered + 1 });

/** A session that is done counts once, for the class lesson and for the earlier one it repeated. */
export function countFinished(s: TodaySession, finished: FinishedCounts): { session: TodaySession; finished: FinishedCounts } {
  if (!isDone(s) || s.finished) return { session: s, finished };
  const next = { ...finished };
  for (const n of [s.lesson, s.earlier]) if (n !== null) next[n] = (next[n] ?? 0) + 1;
  return { session: { ...s, finished: true }, finished: next };
}

/** For the home page: where today's session is. */
export function todayState(s: TodaySession | null, today: DateKey): "new" | "started" | "done" {
  if (s?.date !== today || s.answered === 0) return "new";
  return isDone(s) ? "done" : "started";
}
