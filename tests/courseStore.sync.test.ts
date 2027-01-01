import { beforeAll, describe, expect, it, vi } from "vitest";
import { SYNCED_KEYS } from "@/lib/syncKeys";
import type { TodaySession } from "@/lib/todaySession";

// The class lesson and the daily session have a store of their own. Sync takes the newer copy of a store whole, and the
// learn store changes on every page visit: in there, a page change on a stale device would overwrite the session.

const mem = new Map<string, string>();
const COURSE = "deutsch-learner:course";
const meta = (): Record<string, number> => JSON.parse(mem.get("deutsch-learner:sync-meta") ?? "{}") as Record<string, number>;
const requests: { method: string; body: string }[] = [];

const session: TodaySession = {
  date: "2027-01-01",
  lesson: 5,
  earlier: 1,
  questions: [{ part: "articles", kind: "article", id: "kopf", lesson: null }, { part: "lesson", kind: "word", id: "noun:tag", lesson: 5 }],
  answered: 1,
};

beforeAll(() => {
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { localStorage: storage, addEventListener: () => undefined });
  // The account holds a half-finished session, newer than this device's copy.
  vi.stubGlobal("fetch", async (_url: string, init?: { method?: string; body?: string }) => {
    requests.push({ method: init?.method ?? "GET", body: init?.body ?? "" });
    const items = [{ storeKey: COURSE, data: { state: { lesson: 5, earlierChoice: null, session, finished: { 1: 2 } }, version: 1 }, updatedAt: 5_000 }];
    return { ok: true, status: 200, json: async () => ({ items }) };
  });
});

describe("course store and sync", () => {
  it("is synced", () => expect(SYNCED_KEYS).toContain(COURSE));

  it("changing lastVisit does not mark the course store as changed, so the session survives", async () => {
    const { startSync, flushSync } = await import("@/lib/sync");
    const { useCourseStore } = await import("@/stores/courseStore");
    const { useLearnStore } = await import("@/stores/learnStore");

    await startSync(() => undefined);
    expect(useCourseStore.getState()).toMatchObject({ lesson: 5, session, finished: { 1: 2 } });
    expect(meta()[COURSE]).toBe(5_000);

    useLearnStore.getState().setLastVisit("/verbs");
    expect(meta()["deutsch-learner:learn"]).toBeGreaterThan(5_000);
    expect(meta()[COURSE]).toBe(5_000);
    await flushSync();
    const put = requests.filter((r) => r.method === "PUT").map((r) => r.body).join();
    expect(put).toContain("deutsch-learner:learn");
    expect(put).not.toContain(COURSE);

    // The control: an answer does mark it, and finishing counts both lessons.
    useCourseStore.getState().saveSession({ ...session, answered: 2 });
    expect(meta()[COURSE]).toBeGreaterThan(5_000);
    expect(useCourseStore.getState().finished).toEqual({ 1: 3, 5: 1 });
    await flushSync();
    expect(requests.at(-1)!.body).toContain(COURSE);
  });
});
