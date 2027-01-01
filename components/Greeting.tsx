"use client";

import { useLocale, useTranslations } from "next-intl";
import { GREETING_DE, greetingKind } from "@/lib/greeting";
import { useHomeProgress } from "./useHomeProgress";

/** "Guten Morgen!" by the learner's clock. Read only after mount, so server and client HTML agree; its row is reserved. */
export default function Greeting() {
  const t = useTranslations("Path");
  const locale = useLocale();
  const { ready } = useHomeProgress();
  const greeting = ready ? greetingKind(new Date().getHours()) : null;
  return (
    <p className="flex min-h-7 min-w-0 items-center gap-2" data-greeting={greeting ?? undefined}>
      {greeting && (
        <>
          <bdi dir="ltr" lang="de" className="shrink-0 font-extrabold">
            {GREETING_DE[greeting]}
          </bdi>
          {/* The German interface needs no translation of a German greeting. */}
          {locale !== "de" && <span className="min-w-0 truncate text-sm text-text-muted">{t(`greeting.${greeting}`)}</span>}
        </>
      )}
    </p>
  );
}
