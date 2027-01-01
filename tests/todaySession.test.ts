import { describe, expect, it } from "vitest";
import type { DailySet } from "@/lib/articleTraining";
import { courseContent, courseUnits } from "@/lib/course";
import { dialogues } from "@/lib/dialogues";
import { grammarLessons } from "@/lib/grammar";
import { reviewCards } from "@/lib/reviewData";
import { mulberry32 } from "@/lib/shuffle";
import { advance, buildSession, buildSkipTest, currentQuestion, isDone, sessionFor, TEST_PASS, TEST_SIZE, TODAY_SLOTS, todayState } from "@/lib/todaySession";
import type { TodayInput, TodaySession, UnitPool } from "@/lib/todaySession";
import { unitPools } from "@/lib/todayContent";
import { OPTION_COUNT } from "@/lib/topicPractice";
import { checkCourse } from "@/lib/validation/courseRules";
import de from "@/messages/de.json";
import en from "@/messages/en.json";
import fa from "@/messages/fa.json";
import { UNIT_NUMBERS } from "@/types/course";

const content = courseContent(reviewCards);
const pools: ReadonlyMap<number, UnitPool> = unitPools(content);
const daily: DailySet = { date: "2027-01-01", newIds: ["n1", "n2", "n3", "n4", "n5"], mistakeIds: ["m1", "m2"], hits: {} };
const due = Array.from({ length: 14 }, (_, i) => `noun:c${i}`);

const input = (o: Partial<TodayInput> = {}): TodayInput => ({
  today: "2027-01-01",
  unit: 5,
  completed: [2],
  dueIds: due,
  isDue: () => true,
  daily,
  pools,
  grammar: { results: {}, wrongIds: [] },
  missedWordIds: [],
  spokenIds: [],
  ...o,
});
const rng = (seed = 1) => mulberry32(seed);
const shape = (s: TodaySession) => TODAY_SLOTS.map((slot) => s.questions.filter((q) => q.part === slot.part && q.kind === slot.kind).length);
const answer = (s: TodaySession, n: number) => Array.from({ length: n }).reduce<TodaySession>((x) => advance(x), s);

describe("buildSession", () => {
  it("has every part in the fixed order, with its size", () => {
    const s = buildSession(input(), rng());
    expect(shape(s)).toEqual([10, 5, 5, 5, 3, 3, 3]);
    const order = s.questions.map((q) => TODAY_SLOTS.findIndex((x) => x.part === q.part && x.kind === q.kind));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(s).toMatchObject({ date: "2027-01-01", unit: 5, answered: 0 });
  });

  it("takes the most urgent review cards and never more than are due", () => {
    expect(buildSession(input(), rng()).questions.slice(0, 10).map((q) => q.id)).toEqual(due.slice(0, 10));
    expect(shape(buildSession(input({ dueIds: due.slice(0, 2) }), rng()))[0]).toBe(2);
    expect(shape(buildSession(input({ dueIds: [] }), rng()))[0]).toBe(0);
  });

  it("asks the day's new nouns first, then open mistakes, then nouns already done", () => {
    const articles = (d: DailySet) => buildSession(input({ daily: d }), rng()).questions.filter((q) => q.kind === "article").map((q) => q.id);
    expect(articles(daily)).toEqual(daily.newIds);
    expect(articles({ ...daily, hits: { n1: 2, n2: 2 } })).toEqual(["n3", "n4", "n5", "m1", "m2"]);
    expect(articles({ ...daily, hits: { n1: 2, n2: 2, n3: 2, n4: 2, n5: 2, m1: 1, m2: 1 } })).toHaveLength(5);
  });

  it("takes unit questions from the unit they are labelled with, and repeats nothing", () => {
    for (const unit of [...UNIT_NUMBERS, null]) {
      const completed = unit === null ? UNIT_NUMBERS : UNIT_NUMBERS.filter((n) => n < unit);
      const s = buildSession(input({ unit, completed }), rng(unit ?? 99));
      expect(shape(s), `unit ${unit}`).toEqual([10, 5, 5, 5, 3, 3, 3]);
      expect(new Set(s.questions.map((q) => `${q.kind}:${q.id}`)).size).toBe(s.questions.length);
      for (const q of s.questions) {
        if (q.part === "review" || q.part === "articles") {
          expect(q.unit).toBeNull();
          continue;
        }
        if (unit !== null && q.part !== "earlier") expect(q.unit).toBe(unit);
        if (unit !== null && q.part === "earlier") expect(completed.length ? completed : [unit]).toContain(q.unit);
        const pool = pools.get(q.unit!)!;
        const ids = q.kind === "grammar" ? pool.exercises.map((e) => e.id) : q.kind === "word" ? pool.wordIds : pool.sentenceIds;
        expect(ids).toContain(q.id);
      }
    }
  });

  it("repeats completed units by itself, mistakes first; the current unit while none is completed", () => {
    const earlier = (o: Partial<TodayInput>) => buildSession(input(o), rng()).questions.filter((q) => q.part === "earlier");
    expect(earlier({ completed: [] }).map((q) => q.unit)).toEqual([5, 5, 5, 5, 5, 5]);
    const wrongIds = pools.get(8)!.exercises.slice(0, 3).map((e) => e.id);
    const missedWordIds = pools.get(2)!.wordIds.slice(0, 3);
    const qs = earlier({ completed: [2, 8], grammar: { results: {}, wrongIds }, missedWordIds });
    expect(qs.map((q) => q.id).sort()).toEqual([...wrongIds, ...missedWordIds].sort());
    expect(new Set(qs.map((q) => q.unit))).toEqual(new Set([2, 8]));
  });

  it("after the last unit mixes all units, mistakes first", () => {
    const wrongIds = [1, 4, 6, 8, 11].map((n) => pools.get(n)!.exercises[0].id);
    const s = buildSession(input({ unit: null, completed: UNIT_NUMBERS, grammar: { results: {}, wrongIds } }), rng());
    expect(s.questions.filter((q) => q.part === "unit" && q.kind === "grammar").map((q) => q.id).sort()).toEqual([...new Set(wrongIds)].sort());
    expect(new Set(s.questions.map((q) => q.unit)).size).toBeGreaterThan(3);
  });

  it("does not ask a review card again as a word while there are others", () => {
    const words = pools.get(5)!.wordIds.slice(0, 8);
    const s = buildSession(input({ dueIds: words, missedWordIds: words }), rng());
    expect(s.questions.filter((q) => q.kind === "word" && words.includes(q.id))).toEqual([]);
  });

  it("puts missed grammar exercises first and sentences not said yet", () => {
    const wrongIds = pools.get(5)!.exercises.slice(3, 8).map((e) => e.id);
    const all = pools.get(5)!.sentenceIds;
    const s = buildSession(input({ grammar: { results: {}, wrongIds }, spokenIds: all.slice(3) }), rng());
    expect(s.questions.filter((q) => q.part === "unit" && q.kind === "grammar").map((q) => q.id).sort()).toEqual([...wrongIds].sort());
    expect(s.questions.filter((q) => q.kind === "sentence").map((q) => q.id).sort()).toEqual(all.slice(0, 3).sort());
  });
});

describe("skip test", () => {
  it("asks 10 different questions of the unit only, in every unit", () => {
    expect([TEST_SIZE, TEST_PASS]).toEqual([10, 8]);
    for (const n of UNIT_NUMBERS) {
      const test = buildSkipTest(n, "2027-01-01", pools, rng(n));
      expect(test.questions).toHaveLength(10);
      expect(new Set(test.questions.map((q) => q.id)).size).toBe(10);
      for (const q of test.questions) {
        expect(q.unit).toBe(n);
        expect(q.kind === "grammar" ? pools.get(n)!.exercises.map((e) => e.id) : pools.get(n)!.wordIds).toContain(q.id);
      }
    }
  });
});

describe("sessionFor", () => {
  it("continues the same day at the same place, and starts anew the next day", () => {
    const s = answer(buildSession(input(), rng()), 12);
    expect(sessionFor(s, input(), rng(9))).toBe(s);
    const next = sessionFor(s, input({ today: "2027-01-02" }), rng(9));
    expect(next).toMatchObject({ date: "2027-01-02", answered: 0 });
  });

  it("a new current unit keeps every answered question and replaces only the open ones of the old unit", () => {
    const s = answer(buildSession(input(), rng()), 17); // 10 cards, 5 articles, 2 grammar of unit 5
    const r = sessionFor(s, input({ unit: 7 }), rng(9));
    expect(r.answered).toBe(17);
    expect(r.questions.slice(0, 17)).toEqual(s.questions.slice(0, 17));
    expect(shape(r)).toEqual([10, 5, 5, 5, 3, 3, 3]);
    const open = r.questions.slice(17);
    expect(open.filter((q) => q.part === "unit")).toHaveLength(8);
    for (const q of open) expect(q.unit).toBe(q.part === "earlier" ? 2 : 7);
    // The completed units did not change, so their questions did not either.
    expect(open.filter((q) => q.part === "earlier")).toEqual(s.questions.filter((q) => q.part === "earlier"));
  });

  it("keeps the open cards and articles when the unit changes before they are done", () => {
    const s = answer(buildSession(input(), rng()), 3);
    expect(sessionFor(s, input({ unit: 7 }), rng(9)).questions.slice(0, 15)).toEqual(s.questions.slice(0, 15));
  });

  it("skipping unit 1 on the way: unit 2 takes over and unit 1 becomes the repeated one", () => {
    const s = answer(buildSession(input({ unit: 1, completed: [] }), rng()), 16);
    const r = sessionFor(s, input({ unit: 2, completed: [1] }), rng(9));
    expect(shape(r)).toEqual([10, 5, 5, 5, 3, 3, 3]);
    for (const q of r.questions.slice(16)) expect(q.unit).toBe(q.part === "earlier" ? 1 : 2);
  });

  it("a finished session stays finished when the unit changes", () => {
    const s = buildSession(input(), rng());
    const done = answer(s, s.questions.length);
    expect(sessionFor(done, input({ unit: 8 }), rng())).toBe(done);
  });

  it("drops cards answered elsewhere meanwhile and adds no new ones", () => {
    const s = answer(buildSession(input(), rng()), 2);
    const r = sessionFor(s, input({ isDue: (id) => id !== due[5] }), rng(9));
    expect(shape(r)).toEqual([9, 5, 5, 5, 3, 3, 3]);
    expect(r.questions.some((q) => q.id === due[5])).toBe(false);
  });

  it("replaces articles that left the day's set", () => {
    const s = answer(buildSession(input(), rng()), 11); // the first article is answered
    const r = sessionFor(s, input({ daily: { ...daily, newIds: ["n1", "x2", "x3", "x4", "x5"] } }), rng(9));
    expect(r.questions.filter((q) => q.kind === "article").map((q) => q.id)).toEqual(["n1", "x2", "x3", "x4", "x5"]);
  });
});

describe("finishing", () => {
  it("ends after the last question", () => {
    const s = buildSession(input(), rng());
    const done = answer(s, s.questions.length);
    expect(isDone(done)).toBe(true);
    expect(currentQuestion(done)).toBeNull();
    expect(advance(done)).toBe(done);
  });
  it("tells the home page where the day stands", () => {
    const s = buildSession(input(), rng());
    expect(todayState(null, "2027-01-01")).toBe("new");
    expect(todayState(s, "2027-01-01")).toBe("new");
    expect(todayState(advance(s), "2027-01-01")).toBe("started");
    expect(todayState(answer(s, s.questions.length), "2027-01-01")).toBe("done");
    expect(todayState(answer(s, s.questions.length), "2027-01-02")).toBe("new");
  });
});

describe("units", () => {
  const ctx = { grammarIds: new Set(grammarLessons.map((l) => l.id)), dialogueIds: new Set(dialogues.map((d) => d.id)) };

  it("are valid, and the rules catch wrong ids", () => {
    expect(checkCourse(courseUnits, ctx)).toEqual([]);
    const bad = courseUnits.map((u) => (u.unit === 3 ? { ...u, grammar: ["nope"], vocabulary: ["food:nope", "colors", "colors"], dialogues: ["nope"] } : u));
    expect(checkCourse(bad, ctx)).toHaveLength(4);
    expect(checkCourse(courseUnits.slice(1), ctx)).toHaveLength(1);
  });

  it("have enough for a session in which the same unit is also the repeated one", () => {
    for (const [n, pool] of pools) {
      expect(pool.exercises.length, `grammar ${n}`).toBeGreaterThanOrEqual(8);
      expect(pool.wordIds.length, `words ${n}`).toBeGreaterThanOrEqual(8);
      expect(pool.sentenceIds.length, `sentences ${n}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("have four different meanings to choose from in every topic, in both languages", () => {
    const byId = new Map(reviewCards.map((c) => [c.id, c]));
    for (const u of content.units)
      for (const group of u.words)
        for (const tr of ["en", "fa"] as const) expect(new Set(group.map((id) => byId.get(id)!.translations[tr])).size).toBeGreaterThanOrEqual(OPTION_COUNT);
  });

  it("unit 3 has the colours as nouns and as adjectives", () => {
    const ids = pools.get(3)!.wordIds;
    expect(ids).toContain("adjective:rot");
    expect(ids.some((id) => id.startsWith("noun:"))).toBe(true);
  });

  it("have a name in every language", () => {
    for (const m of [en, fa, de]) {
      expect(Object.keys(m.Units.names)).toEqual(UNIT_NUMBERS.map(String));
      expect(new Set(Object.values(m.Units.names)).size).toBe(12);
    }
  });
});
