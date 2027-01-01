import { expect, it, vi } from "vitest";

it("a store of the class-lesson version starts at unit 1, without its session", async () => {
  const old = { state: { lesson: 9, earlierChoice: null, session: { date: "2027-01-01", lesson: 9, earlier: 1, questions: [], answered: 0 }, finished: { 1: 2 } }, version: 1 };
  const mem = new Map([["deutsch-learner:course", JSON.stringify(old)]]);
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { localStorage: storage });
  const { ensureCourseHydrated, useCourseStore } = await import("@/stores/courseStore");
  await ensureCourseHydrated();
  expect(useCourseStore.getState()).toMatchObject({ unit: 1, completed: [], finished: {}, session: null, extra: null });
  expect(useCourseStore.getState()).not.toHaveProperty("lesson");
});
