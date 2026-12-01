"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import ClockExplorer from "./ClockExplorer";
import NumbersReference from "./NumbersReference";
import PageHeader from "./PageHeader";

const TABS = ["numbers", "ordinals", "calendar", "clock"] as const;
type Tab = (typeof TABS)[number];

/** /numbers: learn tabs (numbers, ordinals, calendar, clock) and a link to the practice drills (/numbers/practice). */
export default function NumbersExplorer() {
  const t = useTranslations("Numbers");
  const [tab, setTab] = useState<Tab>("numbers");

  return (
    <div className="space-y-4">
      <PageHeader title={t("title")} compact="always" />

      <div role="group" aria-label={t("tabsLabel")} className="flex flex-wrap gap-2">
        {TABS.map((id) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className="pill">
            {t(`tabs.${id}`)}
          </button>
        ))}
        {/* Practice has its own focus-mode page: typing there never fights the on-screen keyboard. */}
        <Link href="/numbers/practice" data-practice-link className="pill border-primary bg-primary text-on-primary">
          {t("tabs.practice")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
        </Link>
      </div>

      {tab === "clock" ? (
        <ClockExplorer />
      ) : (
        <NumbersReference section={tab} />
      )}
    </div>
  );
}
