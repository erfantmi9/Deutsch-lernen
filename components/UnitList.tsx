"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { TEST_PASS, TEST_SIZE } from "@/lib/todaySession";
import { SESSIONS_PER_UNIT, START, unitState } from "@/lib/unitProgress";
import { COURSE_UNITS, UNIT_NUMBERS } from "@/types/course";
import { ICONS } from "./nav/navItems";
import { useHomeProgress } from "./useHomeProgress";

/**
 * Home page: the path of units as one vertical line. Every unit opens (one at a time, <details name>, so it also works
 * before hydration) to a practice session and, until it is done, the skip test.
 */
export default function UnitList() {
  const t = useTranslations("Units");
  const { ready, progress: saved } = useHomeProgress();
  const progress = ready ? saved : { ...START, unit: null };

  return (
    <section aria-labelledby="units-title" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="units-title" className="text-2xl font-extrabold">
          {t("title")}
        </h2>
        <p className="text-sm font-bold text-text-muted">{t("count", { done: progress.completed.length, total: COURSE_UNITS })}</p>
      </div>
      <ol className="relative space-y-2 before:absolute before:inset-y-5 before:start-[1.95rem] before:w-0.5 before:bg-border">
        {UNIT_NUMBERS.map((n) => {
          const state = unitState(progress, n);
          const name = t(`names.${n}`);
          return (
            <li key={n} data-unit={n} data-state={state} aria-current={state === "current" ? "step" : undefined} className="relative">
              <details
                name="unit"
                className={"group rounded-2xl border " + (state === "current" ? "border-primary bg-primary-soft" : "border-transparent open:border-border open:bg-surface")}
              >
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-2xl p-3 transition hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
                  <span
                    aria-hidden="true"
                    className={
                      "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ring-4 ring-background " +
                      (state === "done" ? "bg-success text-on-primary" : state === "current" ? "bg-primary text-on-primary" : "bg-surface-2 text-text-muted")
                    }
                  >
                    {state === "done" ? "✓" : t("number", { n })}
                  </span>
                  <span className={"min-w-0 flex-1 font-extrabold " + (state === "done" ? "text-text-muted" : "")}>{name}</span>
                  <span className={"shrink-0 text-xs font-extrabold " + (state === "current" ? "text-primary" : "text-text-muted")}>
                    {state === "done" ? t("stateDone") : state === "current" ? t("stateCurrent") : ""}
                  </span>
                  <span aria-hidden="true" className="shrink-0 text-text-muted transition-transform group-open:rotate-180">
                    {ICONS.chevron}
                  </span>
                </summary>
                <div className="space-y-2 px-3 pb-3 ps-14">
                  {state === "current" && (
                    <p className="text-sm text-text-muted">{t("sessions", { done: progress.finished[n] ?? 0, total: SESSIONS_PER_UNIT })}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/today?unit=${n}`} data-unit-practise className="btn btn-secondary">
                      {t("practise")}
                    </Link>
                    {state !== "done" && (
                      <Link href={`/today?unit=${n}&test=1`} data-unit-skip className="btn btn-secondary">
                        {t("skip")}
                      </Link>
                    )}
                  </div>
                  {state !== "done" && <p className="text-xs text-text-muted">{t("skipHint", { total: TEST_SIZE, pass: TEST_PASS })}</p>}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
