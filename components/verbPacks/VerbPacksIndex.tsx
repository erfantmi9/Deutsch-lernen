"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { nextPack, packNumber, packVerbs, PACK_SECTIONS, VERB_PACKS } from "@/lib/verbPacks";
import PageHeader from "../PageHeader";
import VerbsHeader from "../illustrations/headers/VerbsHeader";
import { useCompletedPacks } from "./useCompletedPacks";
import VerbReviewCard from "./VerbReviewCard";

const PREVIEW = 4;

/** /verbs/packs: the 26 packs in their three sections, in order; done packs ticked, the suggested next one marked. */
export default function VerbPacksIndex() {
  const t = useTranslations("Verbs");
  const format = useFormatter();
  const completed = useCompletedPacks();
  const done = new Set(completed ?? []);
  const suggested = completed ? nextPack(completed) : undefined;

  return (
    <div className="space-y-6">
      <Link href="/verbs" className="btn-ghost -ms-4 gap-1">
        <span aria-hidden="true" className="rtl:-scale-x-100">
          ←
        </span>
        {t("backToList")}
      </Link>

      <PageHeader
        title={t("packs.title")}
        subtitle={t("packs.subtitle")}
        illustration={<VerbsHeader size="100%" />}
        actions={
          completed && (
            <p data-packs-progress className="text-sm font-bold text-text-muted">
              {t("packs.progress", { done: done.size, total: VERB_PACKS.length })}
            </p>
          )
        }
      />

      <VerbReviewCard />

      {PACK_SECTIONS.map((section) => (
        <section key={section} aria-labelledby={`packs-${section}`} className="space-y-3">
          <div>
            <h2 id={`packs-${section}`} className="text-xl font-extrabold">
              {t(`packs.sections.${section}`)}
            </h2>
            <p className="text-sm text-text-muted">{t(`packs.sectionHints.${section}`)}</p>
          </div>
          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {VERB_PACKS.filter((p) => p.section === section).map((pack) => {
              const n = packNumber(pack);
              const isDone = done.has(pack.id);
              const isNext = suggested?.id === pack.id;
              const list = packVerbs(pack);
              return (
                <li key={pack.id}>
                  <Link
                    href={`/verbs/packs/${pack.id}`}
                    data-pack={pack.id}
                    data-done={isDone || undefined}
                    className={
                      "card flex h-full items-start gap-3 p-4 transition duration-150 hover:-translate-y-0.5 hover:border-primary hover:shadow-lift" +
                      (isNext ? " border-primary ring-2 ring-primary/30" : "")
                    }
                  >
                    <span
                      aria-hidden="true"
                      className={
                        "grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-extrabold tabular-nums " +
                        (isDone ? "bg-success text-on-primary" : isNext ? "bg-primary text-on-primary" : "bg-surface-2 text-text-muted")
                      }
                    >
                      {isDone ? "✓" : format.number(n)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="sr-only">{t("packs.packNumber", { n })}: </span>
                        <span className="font-extrabold">{t(`packs.items.${pack.id}.title`)}</span>
                        {isDone && <span className="sr-only">({t("packs.done")})</span>}
                        {isNext && (
                          <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-bold text-primary">{t("packs.next")}</span>
                        )}
                      </span>
                      <bdi dir="ltr" lang="de" className="block truncate text-sm text-text-muted rtl:text-right">
                        {list
                          .slice(0, PREVIEW)
                          .map((v) => v.infinitive)
                          .join(", ")}
                        {list.length > PREVIEW && ", …"}
                      </bdi>
                      <span className="block text-xs text-text-muted">{t("packs.verbCount", { count: list.length })}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
