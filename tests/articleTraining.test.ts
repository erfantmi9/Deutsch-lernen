import { describe, expect, it } from "vitest";
import { applyArticleAnswer, MISTAKE_CLEAR } from "@/lib/articleTraining";
import type { ArticleStats } from "@/lib/articleTraining";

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
