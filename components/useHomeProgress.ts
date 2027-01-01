"use client";

import { useEffect, useState } from "react";
import { dateKey } from "@/lib/dateKey";
import { todayState } from "@/lib/todaySession";
import { useActivityStore } from "@/stores/activityStore";
import { ensureCourseHydrated, useCourseStore } from "@/stores/courseStore";
import { ensureLearnHydrated, useLearnStore } from "@/stores/learnStore";

let hydration: Promise<void> | null = null;

/** Loads every store the home page reads, once per page load. */
function ensureHomeHydrated(): Promise<void> {
  hydration ??= Promise.all([useActivityStore.persist.rehydrate(), ensureLearnHydrated(), ensureCourseHydrated()]).then(() => undefined);
  return hydration;
}

/**
 * Everything the home page shows from saved progress. `ready` is false until the stores have loaded on the client:
 * render a same-size skeleton (aria-busy) until then, never default text that is swapped a moment later.
 */
export function useHomeProgress() {
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState("1970-01-01");

  const unit = useCourseStore((s) => s.unit);
  const finished = useCourseStore((s) => s.finished);
  const completed = useCourseStore((s) => s.completed);
  const session = useCourseStore((s) => s.session);
  const days = useActivityStore((s) => s.days);
  const goal = useLearnStore((s) => s.dailyGoal);

  useEffect(() => {
    let cancelled = false;
    void ensureHomeHydrated().then(() => {
      if (cancelled) return;
      setToday(dateKey());
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    ready,
    /** Where the learner is on the path of units. */
    progress: { unit, finished, completed },
    /** Where today's session (/today) is. */
    session: todayState(session, today),
    todayCount: days[today] ?? 0,
    goal,
    /** Answers given on any day so far, including today. */
    hasActivity: Object.values(days).some((n) => n > 0),
    streakDays: days,
  };
}
