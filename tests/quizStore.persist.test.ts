import { beforeAll, describe, expect, it, vi } from "vitest";

// The quiz store persists to localStorage. Node has none, so provide an in-memory one BEFORE the store module loads.
const mem = new Map<string, string>();
const KEY = "deutsch-learner:quiz";

beforeAll(() => {
  // zustand persist reads window.localStorage, and Node has neither; stubGlobal because recent Node versions
  // define localStorage as a getter-only global that plain assignment cannot replace.
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { localStorage: storage });
});

describe("quizStore persisted shape", () => {
  it("keeps score, streak, bestStreak and wrongWordIds from the OLD shape (no autoAdvance) and defaults autoAdvance to on", async () => {
    // Exactly what versions before the auto-advance setting wrote. The store version is unchanged (1): the new
    // field is additive, and zustand merges persisted state over the defaults, so no migrate() is needed.
    mem.set(KEY, JSON.stringify({ state: { score: 7, streak: 3, bestStreak: 9, wrongWordIds: ["a", "b"] }, version: 1 }));

    const { useQuizStore } = await import("@/stores/quizStore");
    await useQuizStore.persist.rehydrate();

    const s = useQuizStore.getState();
    expect(s.score).toBe(7);
    expect(s.streak).toBe(3);
    expect(s.bestStreak).toBe(9);
    expect(s.wrongWordIds).toEqual(["a", "b"]);
    expect(s.autoAdvance).toBe(true);
    expect(typeof s.answer).toBe("function"); // actions survive the merge

    // Writing back keeps the old data and adds the new field.
    s.setAutoAdvance(false);
    const saved = JSON.parse(mem.get(KEY)!);
    expect(saved.version).toBe(1);
    expect(saved.state).toMatchObject({ score: 7, streak: 3, bestStreak: 9, wrongWordIds: ["a", "b"], autoAdvance: false });
  });

  it("respects a persisted autoAdvance: false", async () => {
    mem.set(KEY, JSON.stringify({ state: { score: 1, streak: 0, bestStreak: 1, wrongWordIds: [], autoAdvance: false }, version: 1 }));
    const { useQuizStore } = await import("@/stores/quizStore");
    await useQuizStore.persist.rehydrate();
    expect(useQuizStore.getState().autoAdvance).toBe(false);
    expect(useQuizStore.getState().score).toBe(1);
  });

  it("loads data saved before the daily set: nothing lost, Today by default, the mistakes list in today's set", async () => {
    vi.resetModules();
    mem.set(KEY, JSON.stringify({ state: { score: 7, streak: 3, bestStreak: 9, wrongWordIds: ["kopf", "hand"], autoAdvance: false }, version: 1 }));
    const { useQuizStore } = await import("@/stores/quizStore");
    await useQuizStore.persist.rehydrate();
    expect(useQuizStore.getState()).toMatchObject({ mode: "today", topics: [], daily: null, introducedIds: [], wrongWordHits: {} });

    useQuizStore.getState().resume();
    const s = useQuizStore.getState();
    expect(s).toMatchObject({ score: 7, streak: 3, bestStreak: 9, wrongWordIds: ["kopf", "hand"], autoAdvance: false });
    expect(s.daily).toMatchObject({ mistakeIds: ["kopf", "hand"] });
    expect(s.currentWord).not.toBeNull();
    const saved = JSON.parse(mem.get(KEY)!);
    expect(saved.version).toBe(1);
    expect(saved.state).toMatchObject({ score: 7, streak: 3, bestStreak: 9, wrongWordIds: ["kopf", "hand"], daily: s.daily });
  });

  it("a reload on the same day keeps the day's nouns and progress; the next day brings new ones", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 2, 1, 23, 50) });
    try {
      const reload = async () => {
        vi.resetModules();
        const { useQuizStore } = await import("@/stores/quizStore");
        await useQuizStore.persist.rehydrate();
        useQuizStore.getState().resume();
        return useQuizStore;
      };
      mem.delete(KEY);
      const page = await reload();
      page.getState().answer(page.getState().currentWord!.article);
      const daily = page.getState().daily!;
      expect(daily.date).toBe("2026-03-01");
      expect(Object.values(daily.hits)).toEqual([1]);

      expect((await reload()).getState().daily).toEqual(daily);

      vi.setSystemTime(new Date(2026, 2, 2, 0, 5));
      const tomorrow = (await reload()).getState().daily!;
      expect(tomorrow).toMatchObject({ date: "2026-03-02", hits: {} });
      expect(tomorrow.newIds).not.toEqual(daily.newIds);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a set answered to its end leaves no question; practise more asks the same nouns again", async () => {
    vi.resetModules();
    mem.delete(KEY);
    const { useQuizStore } = await import("@/stores/quizStore");
    const get = useQuizStore.getState;
    get().resume();
    const { newIds } = get().daily!;
    // More than 10 answers when a single noun is left: another one is asked in between.
    for (let i = 0; i < 30 && get().currentWord; i++) {
      get().answer(get().currentWord!.article);
      get().next();
    }
    expect(get().currentWord).toBeNull();
    expect([...get().introducedIds].sort()).toEqual([...newIds].sort());
    get().practiseMore();
    expect(newIds).toContain(get().currentWord!.id);
    get().setMode("all");
    expect(get().currentWord).not.toBeNull();
    expect(get().daily!.newIds).toEqual(newIds);
  });

  it("a reload keeps the day's 10 mistakes, also after practise more", async () => {
    const { vocab } = await import("@/lib/vocab");
    const wrongWordIds = vocab.filter((w) => !w.pluralOnly).slice(0, 25).map((w) => w.id);
    mem.set(KEY, JSON.stringify({ state: { score: 0, streak: 0, bestStreak: 0, wrongWordIds }, version: 1 }));
    const reload = async () => {
      vi.resetModules();
      const { useQuizStore } = await import("@/stores/quizStore");
      await useQuizStore.persist.rehydrate();
      useQuizStore.getState().resume();
      return useQuizStore.getState();
    };
    const first = await reload();
    expect(first.daily!.mistakeIds).toEqual(wrongWordIds.slice(0, 10));
    const again = await reload();
    expect(again.daily).toEqual(first.daily);
    again.practiseMore();
    const more = await reload();
    expect(more.daily!.mistakeIds).toEqual(wrongWordIds.slice(0, 20));
    expect(more.wrongWordIds).toEqual(wrongWordIds); // the list itself is untouched
  });
});
