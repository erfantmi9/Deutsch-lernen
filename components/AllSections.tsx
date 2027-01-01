"use client";

import { useId, useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CLASS_ATTRIBUTE } from "@/lib/classLesson";
import { useCourseStore } from "@/stores/courseStore";
import { ICONS } from "./nav/navItems";

/**
 * Home page, below the today card. Without a class lesson: the path, the daily goal and the section cards. With one,
 * the path and the cards fold behind an "All sections" button, so the today card has the only main button. The folding
 * is CSS (globals.css, [data-home-sections]): the server HTML is the same for everyone.
 */
export default function AllSections({ path, goal, cards }: { path: ReactNode; goal: ReactNode; cards: ReactNode }) {
  const t = useTranslations("Today");
  const id = useId();
  const [open, setOpen] = useState(false);
  const lesson = useCourseStore((s) => s.lesson);

  // The inline script set it for the page load; this follows a choice made since (here, on /today or by the sync).
  useLayoutEffect(() => {
    if (useCourseStore.persist.hasHydrated()) document.documentElement.toggleAttribute(CLASS_ATTRIBUTE, lesson !== null);
  }, [lesson]);

  return (
    <div data-home-sections data-open={open || undefined} className="flex flex-col gap-10">
      <button
        type="button"
        data-sections-toggle
        aria-expanded={open}
        aria-controls={`${id}-path ${id}-cards`}
        onClick={() => setOpen(!open)}
        className="card min-h-14 w-full items-center justify-between gap-3 px-5 py-3 text-start font-extrabold transition hover:bg-surface-2"
      >
        {t("home.allSections")}
        <span aria-hidden="true" className={"shrink-0 transition-transform " + (open ? "rotate-180" : "")}>
          {ICONS.chevron}
        </span>
      </button>
      <div id={`${id}-path`} data-folded>
        {path}
      </div>
      {goal}
      <div id={`${id}-cards`} data-folded>
        {cards}
      </div>
    </div>
  );
}
