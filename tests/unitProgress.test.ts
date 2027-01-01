import { describe, expect, it } from "vitest";
import { completeUnit, countSession, earlierUnits, SESSIONS_PER_UNIT, START, unitState } from "@/lib/unitProgress";
import type { UnitProgress } from "@/lib/unitProgress";
import { UNIT_NUMBERS } from "@/types/course";

const sessions = (p: UnitProgress, unit: number | null, n: number) => Array.from({ length: n }).reduce<UnitProgress>((x) => countSession(x, unit), p);

describe("unit progress", () => {
  it("starts at unit 1 and moves on after 3 finished sessions", () => {
    expect(SESSIONS_PER_UNIT).toBe(3);
    const two = sessions(START, 1, 2);
    expect(two).toMatchObject({ unit: 1, completed: [], finished: { 1: 2 } });
    expect(countSession(two, 1)).toMatchObject({ unit: 2, completed: [1], finished: { 1: 3 } });
    expect(UNIT_NUMBERS.slice(0, 3).map((n) => unitState(countSession(two, 1), n))).toEqual(["done", "current", "open"]);
  });

  it("practising another unit changes nothing, however often", () => {
    expect(sessions(START, 4, 5)).toBe(START);
    const later = completeUnit(START, 1);
    expect(sessions(later, 1, 5)).toBe(later);
  });

  it("the skip test completes a unit; only skipping the current one moves the path", () => {
    expect(completeUnit(START, 1)).toMatchObject({ unit: 2, completed: [1] });
    const ahead = completeUnit(completeUnit(START, 3), 2);
    expect(ahead).toMatchObject({ unit: 1, completed: [2, 3] });
    // Units skipped earlier are passed over when their turn comes.
    expect(sessions(ahead, 1, 3).unit).toBe(4);
    expect(completeUnit(ahead, 3)).toBe(ahead);
    expect(completeUnit(ahead, 13)).toBe(ahead);
  });

  it("has no current unit after the last one", () => {
    const all = UNIT_NUMBERS.reduce<UnitProgress>((p, n) => sessions(p, n, 3), START);
    expect(all).toMatchObject({ unit: null, completed: UNIT_NUMBERS });
    expect(countSession(all, null)).toBe(all);
  });

  it("repeats the completed units, else the unit itself, and all of them at the end", () => {
    expect(earlierUnits(1, [])).toEqual([1]);
    expect(earlierUnits(4, [1, 2, 3])).toEqual([1, 2, 3]);
    expect(earlierUnits(2, [1, 2])).toEqual([1]);
    expect(earlierUnits(null, UNIT_NUMBERS)).toEqual(UNIT_NUMBERS);
  });
});
