import { describe, expect, it } from "vitest";
import type { DailySet } from "@/lib/articleTraining";
import { courseContent, courseLessons } from "@/lib/course";
import { dialogues } from "@/lib/dialogues";
import { grammarLessons } from "@/lib/grammar";
import { reviewCards } from "@/lib/reviewData";
import { mulberry32 } from "@/lib/shuffle";
import { advance, buildSession, countFinished, currentQuestion, earlierLesson, isDone, sessionFor, TODAY_SLOTS, todayState } from "@/lib/todaySession";
import type { LessonPool, TodayInput, TodaySession } from "@/lib/todaySession";
import { lessonPools } from "@/lib/todayContent";
import { OPTION_COUNT } from "@/lib/topicPractice";
import { checkCourse } from "@/lib/validation/courseRules";

const content = courseContent(reviewCards);
const pools: ReadonlyMap<number, LessonPool> = lessonPools(content);
const daily: DailySet = { date: "2027-01-01", newIds: ["n1", "n2", "n3", "n4", "n5"], mistakeIds: ["m1", "m2"], hits: {} };
const due = Array.from({ length: 14 }, (_, i) => `noun:c${i}`);

const input = (o: Partial<TodayInput> = {}): TodayInput => ({
  today: "2027-01-01",
  lesson: 5,
  earlier: 2,
  dueIds: due,
  isDue: () => true,
  daily,
  pools,
  grammar: { results: {}, wrongIds: [] },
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
    expect(s).toMatchObject({ date: "2027-01-01", lesson: 5, earlier: 2, answered: 0 });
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

  it("takes lesson questions from the lesson they are labelled with, and repeats nothing", () => {
    for (let lesson = 1; lesson <= 12; lesson++) {
      const earlier = lesson > 1 ? lesson - 1 : null;
      const s = buildSession(input({ lesson, earlier }), rng(lesson));
      expect(shape(s), `lesson ${lesson}`).toEqual([10, 5, 5, 5, earlier ? 3 : 0, earlier ? 3 : 0, 3]);
      expect(new Set(s.questions.map((q) => `${q.kind}:${q.id}`)).size).toBe(s.questions.length);
      for (const q of s.questions) {
        if (q.lesson === null) continue;
        expect(q.lesson).toBe(q.part === "earlier" ? earlier : lesson);
        const pool = pools.get(q.lesson)!;
        const ids = q.kind === "grammar" ? pool.exercises.map((e) => e.id) : q.kind === "word" ? pool.wordIds : pool.sentenceIds;
        expect(ids).toContain(q.id);
      }
    }
  });

  it("puts missed grammar exercises first and sentences not said yet", () => {
    const wrongIds = pools.get(5)!.exercises.slice(3, 8).map((e) => e.id);
    const all = pools.get(5)!.sentenceIds;
    const s = buildSession(input({ grammar: { results: {}, wrongIds }, spokenIds: all.slice(3) }), rng());
    expect(s.questions.filter((q) => q.part === "lesson" && q.kind === "grammar").map((q) => q.id).sort()).toEqual([...wrongIds].sort());
    expect(s.questions.filter((q) => q.kind === "sentence").map((q) => q.id).sort()).toEqual(all.slice(0, 3).sort());
  });
});

describe("earlierLesson", () => {
  it("is the earliest lesson with fewer than 3 finished sessions", () => {
    expect(earlierLesson(1, {}, null)).toBeNull();
    expect(earlierLesson(6, {}, null)).toBe(1);
    expect(earlierLesson(6, { 1: 3, 2: 2 }, null)).toBe(2);
    expect(earlierLesson(6, { 1: 3, 2: 5 }, null)).toBe(3);
  });
  it("falls back to the one with the fewest sessions", () => {
    expect(earlierLesson(4, { 1: 5, 2: 3, 3: 4 }, null)).toBe(2);
  });
  it("takes the learner's choice while it is earlier than the class", () => {
    expect(earlierLesson(6, {}, 4)).toBe(4);
    expect(earlierLesson(4, {}, 4)).toBe(1);
    expect(earlierLesson(1, {}, 1)).toBeNull();
  });
});

describe("sessionFor", () => {
  it("continues the same day at the same place, and starts anew the next day", () => {
    const s = answer(buildSession(input(), rng()), 12);
    expect(sessionFor(s, input(), rng(9))).toBe(s);
    const next = sessionFor(s, input({ today: "2027-01-02" }), rng(9));
    expect(next).toMatchObject({ date: "2027-01-02", answered: 0 });
  });

  it("a new class lesson keeps every answered question and replaces only the open ones of the old lesson", () => {
    const s = answer(buildSession(input(), rng()), 17); // 10 cards, 5 articles, 2 grammar of lesson 5
    const r = sessionFor(s, input({ lesson: 7 }), rng(9));
    expect(r.answered).toBe(17);
    expect(r.questions.slice(0, 17)).toEqual(s.questions.slice(0, 17));
    expect(shape(r)).toEqual([10, 5, 5, 5, 3, 3, 3]);
    const open = r.questions.slice(17);
    expect(open.filter((q) => q.part === "lesson")).toHaveLength(8);
    for (const q of open) expect(q.lesson).toBe(q.part === "earlier" ? 2 : 7);
    // The earlier lesson did not change, so its questions did not either.
    expect(open.filter((q) => q.part === "earlier")).toEqual(s.questions.filter((q) => q.part === "earlier"));
  });

  it("keeps the open cards and articles when the lesson changes before they are done", () => {
    const s = answer(buildSession(input(), rng()), 3);
    expect(sessionFor(s, input({ lesson: 7 }), rng(9)).questions.slice(0, 15)).toEqual(s.questions.slice(0, 15));
  });

  it("another earlier lesson replaces only that part; lesson 1 has none", () => {
    const s = answer(buildSession(input(), rng()), 1);
    const other = sessionFor(s, input({ earlier: 3 }), rng(9));
    expect(other.questions.filter((q) => q.part !== "earlier")).toEqual(s.questions.filter((q) => q.part !== "earlier"));
    expect(other.questions.filter((q) => q.part === "earlier").every((q) => q.lesson === 3)).toBe(true);
    expect(shape(sessionFor(s, input({ lesson: 1, earlier: null }), rng(9)))).toEqual([10, 5, 5, 5, 0, 0, 3]);
  });

  it("a finished session stays finished when the lesson changes", () => {
    const s = buildSession(input({ lesson: 1, earlier: null }), rng());
    const done = answer(s, s.questions.length);
    expect(sessionFor(done, input({ lesson: 8 }), rng())).toBe(done);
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
  it("counts once, for the class lesson and the repeated one", () => {
    const s = buildSession(input(), rng());
    expect(countFinished(advance(s), {}).finished).toEqual({});
    const done = answer(s, s.questions.length);
    expect(isDone(done)).toBe(true);
    expect(currentQuestion(done)).toBeNull();
    expect(advance(done)).toBe(done);
    const first = countFinished(done, { 5: 1 });
    expect(first.finished).toEqual({ 5: 2, 2: 1 });
    expect(countFinished(first.session, first.finished).finished).toBe(first.finished);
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

describe("class lessons", () => {
  const ctx = { grammarIds: new Set(grammarLessons.map((l) => l.id)), dialogueIds: new Set(dialogues.map((d) => d.id)) };

  it("are valid, and the rules catch wrong ids", () => {
    expect(checkCourse(courseLessons, ctx)).toEqual([]);
    const bad = courseLessons.map((l) => (l.lesson === 3 ? { ...l, grammar: ["nope"], vocabulary: ["food:nope", "colors", "colors"], dialogues: ["nope"] } : l));
    expect(checkCourse(bad, ctx)).toHaveLength(4);
    expect(checkCourse(courseLessons.slice(1), ctx)).toHaveLength(1);
  });

  it("have enough for a session: also as earlier lesson of the next one", () => {
    for (const [n, pool] of pools) {
      expect(pool.exercises.length, `grammar ${n}`).toBeGreaterThanOrEqual(8);
      expect(pool.wordIds.length, `words ${n}`).toBeGreaterThanOrEqual(8);
      expect(pool.sentenceIds.length, `sentences ${n}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("have four different meanings to choose from in every topic, in both languages", () => {
    const byId = new Map(reviewCards.map((c) => [c.id, c]));
    for (const l of content.lessons)
      for (const group of l.words)
        for (const tr of ["en", "fa"] as const) expect(new Set(group.map((id) => byId.get(id)!.translations[tr])).size).toBeGreaterThanOrEqual(OPTION_COUNT);
  });

  it("lesson 3 has the colours as nouns and as adjectives", () => {
    const ids = pools.get(3)!.wordIds;
    expect(ids).toContain("adjective:rot");
    expect(ids.some((id) => id.startsWith("noun:"))).toBe(true);
  });
});
