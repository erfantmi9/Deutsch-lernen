"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import Mascot from "./illustrations/Mascot";
import { useUnitName } from "./today/useUnitName";
import { useHomeProgress } from "./useHomeProgress";

// Every row keeps its height from the first paint (skeleton) to the hydrated card, so nothing moves.
const TITLE = "truncate text-xl font-extrabold leading-8 sm:text-3xl sm:leading-9";
const LINE = "min-h-5 truncate text-sm leading-5 text-text-muted";
// align-top: the empty skeleton and the labelled button take the same line.
const CTA = "btn btn-primary h-14 align-top w-full px-6 text-lg sm:w-auto sm:min-w-72";

/** The one thing to do now: today's session of the current unit. Once it is done, a quiet way to one more round. */
export default function TodayCard() {
  const t = useTranslations("Today");
  const tPath = useTranslations("Path");
  const unitName = useUnitName();
  const { ready, progress, session } = useHomeProgress();
  const done = ready && session === "done";

  return (
    <section
      aria-labelledby="today-title"
      data-today
      data-state={ready ? session : undefined}
      aria-busy={!ready}
      className="card relative space-y-4 overflow-hidden p-5 sm:p-7"
    >
      <Mascot mood={done ? "celebrating" : "waving"} size={96} className="absolute end-4 top-3 hidden sm:block" />
      <div className="space-y-1 sm:pe-28">
        <h2 id="today-title" className={TITLE}>
          {done ? `✓ ${t("doneTitle")}` : t("title")}
        </h2>
        <p data-today-unit className={LINE}>
          {ready && unitName(progress.unit)}
        </p>
      </div>
      <div className="h-14">
        {!ready ? (
          <span data-hero-cta aria-busy="true" className={CTA + " animate-pulse opacity-60 hover:translate-y-0"}>
            <span className="sr-only">{tPath("loading")}</span>
          </span>
        ) : done ? (
          <Link data-one-more href={`/today?unit=${progress.unit ?? "all"}`} className="inline-flex min-h-11 items-center text-sm font-bold text-text-muted underline">
            {t("oneMore")}
          </Link>
        ) : (
          <Link data-hero-cta href="/today" className={CTA}>
            <span className="truncate">{t(session === "started" ? "home.resume" : "home.start")}</span>
            <span aria-hidden="true" className="rtl:-scale-x-100">
              →
            </span>
          </Link>
        )}
      </div>
    </section>
  );
}
