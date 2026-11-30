"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useTranslateStore } from "@/stores/translateStore";
import type { I18n3 } from "@/types/common";
import PageHeader from "../PageHeader";
import ProgressRing from "../ProgressRing";

export interface LessonSummary {
  id: string;
  order: number;
  title: I18n3;
  grammar: I18n3[];
  words: string[];
}

type Locale = "en" | "fa" | "de";

/** The list of Übersetzen lessons with each one's best score. */
export default function TranslateHome({ lessons }: { lessons: LessonSummary[] }) {
  const t = useTranslations("Translate");
  const locale = useLocale() as Locale;
  const results = useTranslateStore((s) => s.results);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(useTranslateStore.persist.rehydrate()).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const how = t.raw("how") as string[];
  const separator = locale === "fa" ? "، " : ", ";

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <section className="card space-y-2 p-5" aria-labelledby="tr-how">
        <h2 id="tr-how" className="font-extrabold">
          {t("howTitle")}
        </h2>
        <ol className="list-inside list-decimal space-y-1 text-sm text-text-muted">
          {how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </section>

      <ul className="grid gap-3" data-translate-lessons>
        {lessons.map((l) => {
          const r = ready ? results[l.id] : undefined;
          return (
            <li key={l.id} className="min-w-0">
              <Link
                href={`/translate/${l.id}`}
                className="card flex items-center justify-between gap-3 p-4 transition duration-150 hover:-translate-y-0.5 hover:shadow-lift"
              >
                <span className="min-w-0 space-y-0.5">
                  <span className="eyebrow block">{t("lesson", { n: l.order })}</span>
                  <span className="block font-extrabold">{l.title[locale]}</span>
                  <span className="block text-sm text-text-muted">{t("grammarList", { list: l.grammar.map((g) => g[locale]).join(separator) })}</span>
                  <span dir="ltr" lang="de" className="block truncate text-xs text-text-muted">
                    {l.words.join(" · ")}
                  </span>
                  <span className="block text-xs font-bold text-text-muted">{r ? t("best", { score: r.best }) : t("notStarted")}</span>
                </span>
                <ProgressRing value={r ? r.best / 10 : 0} size={44} label={r ? t("best", { score: r.best }) : t("notStarted")} />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
