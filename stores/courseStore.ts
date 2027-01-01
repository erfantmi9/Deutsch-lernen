import { create } from "zustand";
import { persist } from "zustand/middleware";
import { isDone } from "@/lib/todaySession";
import type { TodaySession } from "@/lib/todaySession";
import { completeUnit, countSession, START } from "@/lib/unitProgress";
import type { UnitProgress } from "@/lib/unitProgress";

/**
 * The learner's place on the path of units and the sessions of /today. A store of its own, not part of the learn store:
 * that one saves every page visit, and sync takes the newer copy of a store whole, so a visit on another device would
 * bring back an old session.
 */
interface CourseState extends UnitProgress {
  /** Today's session. */
  session: TodaySession | null;
  /** The latest extra one: one more round, or practice of a unit from the list. */
  extra: TodaySession | null;
  /** Saves a session after an answer, and counts it once when it is done. */
  saveSession: (session: TodaySession, slot: "session" | "extra") => void;
  /** The skip test was passed. */
  completeUnit: (unit: number) => void;
}

const SAVED_NOTHING = { ...START, session: null, extra: null };

export const useCourseStore = create<CourseState>()(
  persist(
    (set) => ({
      ...SAVED_NOTHING,
      saveSession: (session, slot) =>
        set((s) => {
          if (!isDone(session) || session.finished) return { [slot]: session };
          return { ...countSession(s, session.unit), [slot]: { ...session, finished: true } };
        }),
      completeUnit: (unit) => set((s) => completeUnit(s, unit)),
    }),
    {
      name: "deutsch-learner:course",
      version: 2,
      skipHydration: true, // call ensureCourseHydrated() on the client after mount
      partialize: ({ unit, finished, completed, session, extra }) => ({ unit, finished, completed, session, extra }),
      // Version 1 (never released) followed a lesson the learner chose. Everyone starts at unit 1.
      migrate: () => SAVED_NOTHING,
    },
  ),
);

let hydration: Promise<void> | null = null;

/** Loads the saved values once per page load. Must finish before any write. */
export function ensureCourseHydrated(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  hydration ??= Promise.resolve(useCourseStore.persist.rehydrate()).then(() => undefined);
  return hydration;
}
