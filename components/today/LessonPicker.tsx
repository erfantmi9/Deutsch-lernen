"use client";

import { useTranslations } from "next-intl";
import { earlierLesson } from "@/lib/todaySession";
import { useCourseStore } from "@/stores/courseStore";
import { COURSE_LESSONS } from "@/types/course";

const LESSONS = Array.from({ length: COURSE_LESSONS }, (_, i) => i + 1);
const SELECT =
  "block min-h-11 w-full min-w-0 rounded-full border border-border bg-surface px-3 text-sm font-bold text-text focus-visible:border-primary disabled:opacity-60";

/**
 * The class lesson (1 to 12 or no class) and, from lesson 2, the earlier lesson to repeat. Both take one row whose
 * height never changes, so nothing below moves when the saved values load. `ready`: the course store has loaded.
 */
export default function LessonPicker({ ready }: { ready: boolean }) {
  const t = useTranslations("Today");
  const lesson = useCourseStore((s) => s.lesson);
  const choice = useCourseStore((s) => s.earlierChoice);
  const finished = useCourseStore((s) => s.finished);
  const setLesson = useCourseStore((s) => s.setLesson);
  const setEarlierChoice = useCourseStore((s) => s.setEarlierChoice);
  const value = ready ? lesson : null;
  const automatic = value === null ? null : earlierLesson(value, finished, null);

  return (
    <div data-lesson-picker className="grid grid-cols-2 gap-3 sm:max-w-md">
      <label className="min-w-0 space-y-1">
        <span className="block truncate text-xs font-bold text-text-muted">{t("classLesson")}</span>
        <select
          data-class-lesson
          className={SELECT}
          disabled={!ready}
          value={value ?? ""}
          onChange={(e) => setLesson(e.target.value === "" ? null : Number(e.target.value))}
        >
          <option value="">{ready ? t("noClass") : ""}</option>
          {LESSONS.map((n) => (
            <option key={n} value={n}>
              {t("lessonOption", { n })}
            </option>
          ))}
        </select>
      </label>
      {value !== null && automatic !== null && (
        <label className="min-w-0 space-y-1">
          <span className="block truncate text-xs font-bold text-text-muted">{t("earlierLabel")}</span>
          <select
            data-earlier-lesson
            className={SELECT}
            value={choice !== null && choice < value ? choice : ""}
            onChange={(e) => setEarlierChoice(e.target.value === "" ? null : Number(e.target.value))}
          >
            <option value="">{t("earlierAuto", { n: automatic })}</option>
            {LESSONS.slice(0, value - 1).map((n) => (
              <option key={n} value={n}>
                {t("lessonOption", { n })}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
