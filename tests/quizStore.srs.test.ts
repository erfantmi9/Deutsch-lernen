import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { vocab } from "@/lib/vocab";
import type { Article } from "@/types/vocab";

// A wrong article adds the noun to the review deck. In-memory localStorage, as in quizStore.persist.test.ts.
const mem = new Map<string, string>();
const SRS_KEY = "deutsch-learner:srs";
const kopf = vocab.find((w) => w.id === "kopf")!;
const saved = (id: string) => ({ id, ease: 2.1, interval: 12, reps: 4, lapses: 1, due: "2030-01-01", added: "2024-01-01", last: "2029-12-20" });
const seedDeck = (...ids: string[]) =>
  mem.set(SRS_KEY, JSON.stringify({ state: { cards: Object.fromEntries(ids.map((id) => [id, saved(id)])), log: {}, newPerDay: 7 }, version: 1 }));
const deck = () => JSON.parse(mem.get(SRS_KEY)!).state;

beforeAll(() => {
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { localStorage: storage });
});

beforeEach(() => {
  mem.clear();
  vi.resetModules(); // the deck is loaded once per page load: every test is a new page
});

async function answerKopf(article: Article) {
  const { useQuizStore } = await import("@/stores/quizStore");
  useQuizStore.setState({ currentWord: kopf, lastAnswer: null });
  useQuizStore.getState().answer(article);
  await new Promise((r) => setTimeout(r, 0));
}

describe("a wrong article adds the noun to the review deck", () => {
  it("loads the saved deck first, so its cards and settings survive", async () => {
    seedDeck("noun:hand", "verb:gehen");
    await answerKopf("die");
    expect(Object.keys(deck().cards).sort()).toEqual(["noun:hand", "noun:kopf", "verb:gehen"]);
    expect(deck().cards["noun:hand"]).toEqual(saved("noun:hand"));
    expect(deck().cards["noun:kopf"]).toMatchObject({ id: "noun:kopf", reps: 0, interval: 0 });
    expect(deck().newPerDay).toBe(7);
  });

  it("does not change a card that is already in the deck", async () => {
    seedDeck("noun:kopf");
    await answerKopf("das");
    expect(deck().cards).toEqual({ "noun:kopf": saved("noun:kopf") });
  });

  it("adds nothing after a right article", async () => {
    seedDeck("noun:hand");
    await answerKopf("der");
    expect(Object.keys(deck().cards)).toEqual(["noun:hand"]);
  });
});
