"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { currentStreak } from "@/lib/activity";
import { dateKey } from "@/lib/dateKey";
import { GOAL_CHOICES, goalFraction } from "@/lib/learningPath";
import { useLearnStore } from "@/stores/learnStore";
import ProgressRing from "./ProgressRing";
import { useHomeProgress } from "./useHomeProgress";

/** Daily goal and streak. Rendered only after the first answer: before that there is nothing to measure. */
export default function HomeGoal() {
  const t = useTranslations("Path");
  const setGoal = useLearnStore((s) => s.setDailyGoal);
  const { ready, hasActivity, todayCount, goal, streakDays } = useHomeProgress();
  if (!ready || !hasActivity) return null;

  const fraction = goalFraction(todayCount, goal);
  const streak = currentStreak(streakDays, dateKey());

  return (
    <section aria-labelledby="goal-title" data-goal className="card flex flex-wrap items-center gap-4 p-5">
      <ProgressRing value={fraction} size={84} label={t("goalRing", { percent: Math.round(fraction * 100) })} />
      <div className="min-w-0 flex-1 space-y-2">
        <h2 id="goal-title" className="font-extrabold">
          {t("goalTitle")}
        </h2>
        <p className="text-sm text-text-muted" aria-live="polite">
          {fraction >= 1 ? t("goalDone") : t("goalProgress", { done: todayCount, goal })}
          {streak > 0 && <> · {t("streak", { count: streak })}</>}
        </p>
        <div role="group" aria-label={t("goalChoose")} className="flex flex-wrap items-center gap-2">
          {GOAL_CHOICES.map((g) => (
            <button key={g} type="button" aria-pressed={goal === g} onClick={() => setGoal(g)} className="pill min-h-11 px-4">
              {g}
            </button>
          ))}
          <Link href="/progress" className="ms-auto text-sm font-bold underline">
            {t("progressLink")}
          </Link>
        </div>
      </div>
    </section>
  );
}
