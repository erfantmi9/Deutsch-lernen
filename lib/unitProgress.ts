/** Where the learner is on the path of units. Pure. */

import { COURSE_UNITS, UNIT_NUMBERS } from "../types/course";

/** Finished sessions that complete the current unit. */
export const SESSIONS_PER_UNIT = 3;

export interface UnitProgress {
  /** The current unit; null once every unit is completed. */
  unit: number | null;
  /** Finished sessions per unit, counted while it was the current one. */
  finished: Readonly<Record<string, number>>;
  completed: readonly number[];
}

export const START: UnitProgress = { unit: 1, finished: {}, completed: [] };

export const isUnit = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= COURSE_UNITS;

/** Completes a unit (by sessions or by the skip test). The current unit only moves when it is the completed one. */
export function completeUnit(p: UnitProgress, n: number): UnitProgress {
  if (!isUnit(n) || p.completed.includes(n)) return p;
  const completed = [...p.completed, n].sort((a, b) => a - b);
  return { ...p, completed, unit: p.unit === n ? (UNIT_NUMBERS.find((u) => !completed.includes(u)) ?? null) : p.unit };
}

/** One finished session. Only sessions of the current unit count: practising another one never moves the path. */
export function countSession(p: UnitProgress, unit: number | null): UnitProgress {
  if (unit === null || unit !== p.unit) return p;
  const count = (p.finished[unit] ?? 0) + 1;
  const next = { ...p, finished: { ...p.finished, [unit]: count } };
  return count >= SESSIONS_PER_UNIT ? completeUnit(next, unit) : next;
}

export function unitState(p: UnitProgress, n: number): "done" | "current" | "open" {
  return p.completed.includes(n) ? "done" : p.unit === n ? "current" : "open";
}

/** Units the "once more" part of a session repeats: the completed ones, else the session's own. */
export function earlierUnits(unit: number | null, completed: readonly number[]): readonly number[] {
  if (unit === null) return UNIT_NUMBERS;
  const others = completed.filter((n) => n !== unit);
  return others.length > 0 ? others : [unit];
}
