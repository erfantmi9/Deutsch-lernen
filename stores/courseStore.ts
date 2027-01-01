import { create } from "zustand";
import { persist } from "zustand/middleware";
import { countFinished, isLessonNumber } from "@/lib/todaySession";
import type { FinishedCounts, TodaySession } from "@/lib/todaySession";

/**
 * The learner's class and the daily session of /today. A store of its own, not part of the learn store: that one saves
 * every page visit, and sync takes the newer copy of a store whole, so a visit on another device would bring back an
 * old session.
 */
interface CourseState {
  /** The lesson the class is at; null = no class. */
  lesson: number | null;
  /** The earlier lesson the learner wants to repeat; null = chosen by earlierLesson(). */
  earlierChoice: number | null;
  session: TodaySession | null;
  finished: FinishedCounts;
  setLesson: (lesson: number | null) => void;
  setEarlierChoice: (lesson: number | null) => void;
  /** Saves the session after an answer, and counts it when it is done. */
  saveSession: (session: TodaySession) => void;
}

export const useCourseStore = create<CourseState>()(
  persist(
    (set) => ({
      lesson: null,
      earlierChoice: null,
      session: null,
      finished: {},
      setLesson: (lesson) => set({ lesson: isLessonNumber(lesson) ? lesson : null }),
      setEarlierChoice: (lesson) => set({ earlierChoice: isLessonNumber(lesson) ? lesson : null }),
      saveSession: (session) => set((s) => countFinished(session, s.finished)),
    }),
    {
      name: "deutsch-learner:course",
      version: 1,
      skipHydration: true, // call ensureCourseHydrated() on the client after mount
      partialize: (s) => ({ lesson: s.lesson, earlierChoice: s.earlierChoice, session: s.session, finished: s.finished }),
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
