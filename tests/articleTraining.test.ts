import { describe, expect, it } from "vitest";
import {
  applyArticleAnswer,
  applyDailyAnswer,
  changeTopics,
  dailyOpen,
  dailyProgress,
  dailySetFor,
  gradeAllowed,
  isNewNounDone,
  MISTAKE_CLEAR,
  MISTAKES_PER_DAY,
  NEW_PER_DAY,
  pickDailyNoun,
  repeatDaily,
} from "@/lib/articleTraining";
import type { ArticleStats, DailyOptions } from "@/lib/articleTraining";
import { GRADES } from "@/lib/srs";
import { mulberry32 } from "@/lib/shuffle";
import { vocab, vocabById } from "@/lib/vocab";

const stats = (over: Partial<ArticleStats> = {}): ArticleStats => ({
  score: 0,
  streak: 0,
  bestStreak: 0,
  wrongWordIds: [],
  wrongWordHits: {},
  ...over,
});
const answers = (from: ArticleStats, id: string, ...results: boolean[]) => results.reduce((s, ok) => applyArticleAnswer(s, id, ok), from);

describe("mistakes need three correct answers", () => {
  it("a noun leaves the list only after the third correct answer", () => {
    expect(MISTAKE_CLEAR).toBe(3);
    const missed = answers(stats(), "kopf", false);
    expect(missed).toMatchObject({ wrongWordIds: ["kopf"], wrongWordHits: { kopf: 0 } });
    const two = answers(missed, "kopf", true, true);
    expect(two).toMatchObject({ wrongWordIds: ["kopf"], wrongWordHits: { kopf: 2 } });
    expect(answers(two, "kopf", true)).toMatchObject({ wrongWordIds: [], wrongWordHits: {} });
  });

  it("a new mistake resets the count and never lists the noun twice", () => {
    const again = answers(stats(), "kopf", false, true, true, false);
    expect(again).toMatchObject({ wrongWordIds: ["kopf"], wrongWordHits: { kopf: 0 } });
    expect(answers(again, "kopf", true, true).wrongWordIds).toEqual(["kopf"]);
    expect(answers(again, "kopf", true, true, true).wrongWordIds).toEqual([]);
  });

  it("answers to other nouns in between do not touch the count", () => {
    const s = answers(answers(answers(stats(), "kopf", false, true), "arm", false), "hand", true);
    expect(s).toMatchObject({ wrongWordIds: ["kopf", "arm"], wrongWordHits: { kopf: 1, arm: 0 } });
  });

  it("nouns listed before the count existed start at zero", () => {
    const old = stats({ wrongWordIds: ["kopf"] });
    expect(answers(old, "kopf", true)).toMatchObject({ wrongWordIds: ["kopf"], wrongWordHits: { kopf: 1 } });
  });

  it("score and streaks count as before", () => {
    expect(answers(stats(), "kopf", true, true, false, true)).toMatchObject({ score: 3, streak: 1, bestStreak: 2 });
  });
});

describe("the day's set", () => {
  const options = (over: Partial<DailyOptions> = {}): DailyOptions => ({
    today: "2026-03-01",
    nouns: vocab,
    topics: [],
    wrongWordIds: [],
    introducedIds: [],
    ...over,
  });
  const categories = (ids: readonly string[]) => new Set(ids.map((id) => vocabById.get(id)!.category));

  it("has 5 new nouns and the mistakes list, which is never asked as new", () => {
    const wrongWordIds = ["kopf", "hand"];
    const set = dailySetFor(null, options({ wrongWordIds }), mulberry32(1));
    expect(set).toMatchObject({ date: "2026-03-01", mistakeIds: wrongWordIds, hits: {} });
    expect(new Set(set.newIds).size).toBe(NEW_PER_DAY);
    expect(set.newIds.filter((id) => wrongWordIds.includes(id))).toEqual([]);
  });

  it("is stable within a day, whatever changes meanwhile", () => {
    const fresh = dailySetFor(null, options(), mulberry32(1));
    const set = applyDailyAnswer(fresh, fresh.newIds[0], true);
    const later = options({ wrongWordIds: ["kopf"], introducedIds: ["hand"], topics: ["food"] });
    expect(dailySetFor(set, later, mulberry32(2))).toBe(set);
  });

  it("is new the next day, without the nouns already introduced", () => {
    const first = dailySetFor(null, options(), mulberry32(1));
    const introducedIds = first.newIds;
    const next = dailySetFor(first, options({ today: "2026-03-02", introducedIds }), mulberry32(1));
    expect(next.date).toBe("2026-03-02");
    expect(next.newIds).toHaveLength(NEW_PER_DAY);
    expect(next.newIds.filter((id) => introducedIds.includes(id))).toEqual([]);
  });

  it("takes new nouns only from the chosen topics; mistakes come from any", () => {
    const set = dailySetFor(null, options({ topics: ["food", "body"], wrongWordIds: ["arzt"] }), mulberry32(3));
    for (const c of categories(set.newIds)) expect(["food", "body"]).toContain(c);
  });

  it("fills up with earlier nouns of the topic when it has no new ones left", () => {
    const introducedIds = vocab.filter((w) => w.category === "body").map((w) => w.id).slice(2);
    const set = dailySetFor(null, options({ topics: ["body"], introducedIds }), mulberry32(4));
    expect(set.newIds).toHaveLength(NEW_PER_DAY);
    expect(set.newIds.filter((id) => !introducedIds.includes(id))).toHaveLength(2);
    expect([...categories(set.newIds)]).toEqual(["body"]);
  });

  it("never holds a plural-only or unknown noun", () => {
    const wrongWordIds = ["eltern", "gone", "kopf"];
    for (let seed = 0; seed < 100; seed++) {
      const set = dailySetFor(null, options({ topics: ["family"], wrongWordIds }), mulberry32(seed));
      expect(set.mistakeIds).toEqual(["kopf"]);
      expect(set.newIds.filter((id) => vocabById.get(id)!.pluralOnly)).toEqual([]);
    }
    const old = { date: "2026-03-01", newIds: ["gone", "hand"], mistakeIds: [], hits: {} };
    expect(dailySetFor(old, options(), mulberry32(1)).newIds).toEqual(["hand"]);
  });

  it("new topics swap only nouns that were not answered yet", () => {
    const set = dailySetFor(null, options({ topics: ["food"] }), mulberry32(5));
    const answered = applyDailyAnswer(set, set.newIds[0], false);
    const changed = changeTopics(answered, options({ topics: ["city"] }), mulberry32(6));
    expect(changed.newIds).toHaveLength(NEW_PER_DAY);
    expect(changed.newIds[0]).toBe(set.newIds[0]);
    expect([...categories(changed.newIds.slice(1))]).toEqual(["city"]);
    const finished = { ...set, finished: true as const };
    expect(changeTopics(finished, options({ topics: ["city"] }), mulberry32(6))).toBe(finished);
  });

  it("a new noun needs two right answers, not in a row; a mistake needs one", () => {
    let set = dailySetFor(null, options({ wrongWordIds: ["kopf"] }), mulberry32(7));
    const id = set.newIds[0];
    set = applyDailyAnswer(set, id, true);
    set = applyDailyAnswer(set, id, false);
    expect(dailyOpen(set)).toContain(id);
    expect(isNewNounDone(set, id)).toBe(false);
    set = applyDailyAnswer(set, id, true);
    expect(isNewNounDone(set, id)).toBe(true);
    set = applyDailyAnswer(set, "kopf", true);
    expect(dailyOpen(set)).toEqual(set.newIds.slice(1));
    expect(dailyProgress(set)).toEqual({ done: 3, total: 11 });
  });

  it("ends after every noun is done, never asking the same noun twice in a row", () => {
    for (let seed = 0; seed < 50; seed++) {
      const rng = mulberry32(seed);
      let set = dailySetFor(null, options({ wrongWordIds: ["kopf"] }), rng);
      let last: string | null = null;
      let asked = 0;
      for (let id = pickDailyNoun(set, null, rng); id !== null; id = pickDailyNoun(set, last, rng)) {
        expect(id).not.toBe(last);
        set = applyDailyAnswer(set, id, rng() < 0.7);
        last = id;
        expect(++asked).toBeLessThan(500);
      }
      expect(set.finished).toBe(true);
      expect(dailyProgress(set)).toEqual({ done: 11, total: 11 });
    }
  });

  it("practise more repeats the day's nouns with the current mistakes", () => {
    const set = dailySetFor(null, options({ wrongWordIds: ["kopf"] }), mulberry32(8));
    const again = repeatDaily({ ...set, finished: true }, { nouns: vocab, wrongWordIds: ["hand", set.newIds[0]] });
    expect(again).toMatchObject({ date: set.date, newIds: set.newIds, mistakeIds: ["hand"], hits: {}, finished: true });
  });
});

describe("at most 10 mistakes a day", () => {
  const nouns = vocab.filter((w) => !w.pluralOnly);
  const wrongWordIds = nouns.slice(0, 25).map((w) => w.id).reverse(); // not in dictionary order: the list's own order counts
  const options = (over: Partial<DailyOptions> = {}): DailyOptions => ({
    today: "2026-03-01",
    nouns: vocab,
    topics: [],
    wrongWordIds,
    introducedIds: [],
    ...over,
  });

  it("takes the 10 oldest; the rest wait and are not asked as new", () => {
    expect(MISTAKES_PER_DAY).toBe(10);
    const set = dailySetFor(null, options(), mulberry32(1));
    expect(set.mistakeIds).toEqual(wrongWordIds.slice(0, 10));
    expect(set.newIds.filter((id) => wrongWordIds.includes(id))).toEqual([]);
    expect(dailyProgress(set).total).toBe(20);
  });

  it("a repeated mistake keeps its place, a first one goes to the end", () => {
    const s = answers(answers(stats({ wrongWordIds: ["kopf", "hand"] }), "kopf", false), "arm", false);
    expect(s.wrongWordIds).toEqual(["kopf", "hand", "arm"]);
  });

  it("the selection stays for the day; the next day moves on past the cleared ones", () => {
    const set = dailySetFor(null, options(), mulberry32(1));
    const left = wrongWordIds.slice(4);
    expect(dailySetFor(set, options({ wrongWordIds: left }), mulberry32(2))).toBe(set);
    expect(dailySetFor(set, options({ wrongWordIds: left, today: "2026-03-02" }), mulberry32(2)).mistakeIds).toEqual(left.slice(0, 10));
  });

  it("practise more keeps the day's mistakes and adds the next 10, then what is left", () => {
    const set = dailySetFor(null, options(), mulberry32(1));
    const second = repeatDaily(set, options());
    expect(second.mistakeIds).toEqual(wrongWordIds.slice(0, 20));
    expect(second.newIds).toEqual(set.newIds);
    expect(repeatDaily(second, options()).mistakeIds).toEqual(wrongWordIds);
    // Mistakes cleared meanwhile leave the round.
    expect(repeatDaily(set, options({ wrongWordIds: wrongWordIds.slice(2) })).mistakeIds).toEqual(wrongWordIds.slice(2, 20));
  });
});

describe("article step of a review card", () => {
  it("a wrong article leaves only again and hard", () => {
    expect(GRADES.filter((g) => gradeAllowed(g, "die", "der"))).toEqual(["again", "hard"]);
    expect(GRADES.filter((g) => gradeAllowed(g, "der", "der"))).toEqual(GRADES);
  });

  it("nothing can be graded before the choice; cards without an article are not limited", () => {
    expect(GRADES.filter((g) => gradeAllowed(g, null, "der"))).toEqual([]);
    expect(GRADES.filter((g) => gradeAllowed(g, null, undefined))).toEqual(GRADES);
  });
});
