"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getPack, isPerfektPack, neighbours, packNumber, packVerbs, PACK_PASS } from "@/lib/verbPacks";
import { SESSION_LENGTH } from "@/lib/verbDrill";
import { useVerbStore } from "@/stores/verbStore";
import VerbCard from "../VerbCard";
import VerbTable from "../VerbTable";
import { useCompletedPacks } from "./useCompletedPacks";

/**
 * /verbs/packs/[id]: learn a pack, then practise it. The pattern in a sentence or two, the model verb's full table,
 * the pack's verb cards (each opens the verb's page), then "Practise this pack" (/verbs/practice?pack=…).
 */
export default function VerbPackView({ packId }: { packId: string }) {
  const t = useTranslations("Verbs");
  const locale = useLocale() as "en" | "fa" | "de";
  const pack = getPack(packId)!;
  const list = packVerbs(pack);
  const model = list[0];
  const n = packNumber(pack);
  const { prev, next } = neighbours(pack);
  const completed = useCompletedPacks();
  const isDone = completed?.includes(pack.id) ?? false;
  const wrongVerbIds = useVerbStore((s) => s.wrongVerbIds);
  const de = (chunks: ReactNode) => (
    <bdi dir="ltr" lang="de" className="font-extrabold">
      {chunks}
    </bdi>
  );

  return (
    <div className="space-y-6">
      <Link href="/verbs/packs" className="btn-ghost -ms-4 gap-1">
        <span aria-hidden="true" className="rtl:-scale-x-100">
          ←
        </span>
        {t("packs.allPacks")}
      </Link>

      <header className="card-hero space-y-3 p-5 sm:p-6">
        <p className="eyebrow">
          {t("packs.packNumber", { n })} · {t(`packs.sections.${pack.section}`)}
        </p>
        <h1 className="flex flex-wrap items-center gap-3 text-3xl font-extrabold sm:text-4xl">
          {t(`packs.items.${pack.id}.title`)}
          {isDone && (
            <span data-pack-done className="rounded-full bg-success-soft px-3 py-1 text-sm font-bold text-success">
              ✓ {t("packs.done")}
            </span>
          )}
        </h1>
        <section aria-labelledby="pack-pattern" className="rounded-2xl bg-surface-2 p-4">
          <h2 id="pack-pattern" className="mb-1 text-sm font-bold text-text-muted">
            {t("packs.pattern")}
          </h2>
          <p data-pack-focus className="leading-relaxed">
            {t.rich(`packs.items.${pack.id}.focus`, { de })}
          </p>
        </section>
        <PackSteps packId={pack.id} perfekt={isPerfektPack(pack)} withHints />
      </header>

      <section aria-labelledby="pack-model" className="space-y-3">
        <h2 id="pack-model" className="text-xl font-extrabold">
          {t.rich("packs.model", { verb: model.infinitive, de })}
        </h2>
        <VerbTable verb={model} heading="h3" initialTab={isPerfektPack(pack) ? "perfekt" : "praesens"} />
      </section>

      <section aria-labelledby="pack-verbs" className="space-y-3">
        <h2 id="pack-verbs" className="text-xl font-extrabold">
          {t("packs.verbsInPack")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((v) => (
            <li key={v.id}>
              <VerbCard verb={v} href={`/verbs/${v.id}`} locale={locale} needsPractice={wrongVerbIds.includes(v.id)} />
            </li>
          ))}
        </ul>
      </section>

      <PackSteps packId={pack.id} />

      <nav aria-label={t("packs.packNav")} className="flex items-stretch justify-between gap-3">
        {prev ? (
          <Link href={`/verbs/packs/${prev.id}`} rel="prev" className="btn btn-secondary">
            <span aria-hidden="true" className="rtl:-scale-x-100">
              ←
            </span>
            <span className="sr-only">{t("packs.previousPack")}: </span>
            {t(`packs.items.${prev.id}.title`)}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={`/verbs/packs/${next.id}`} rel="next" className="btn btn-secondary">
            <span className="sr-only">{t("packs.nextPack")}: </span>
            {t(`packs.items.${next.id}.title`)}
            <span aria-hidden="true" className="rtl:-scale-x-100">
              →
            </span>
          </Link>
        )}
      </nav>
    </div>
  );
}

/**
 * The pack's two exercises, in order: 1. fill the table (all six forms of each verb), 2. the 15-question practice that
 * completes the pack. `withHints` (the header): a line under each, and the data-* hooks the e2e tests use.
 */
function PackSteps({ packId, perfekt = false, withHints = false }: { packId: string; perfekt?: boolean; withHints?: boolean }) {
  const t = useTranslations("Verbs");
  const arrow = (
    <span aria-hidden="true" className="rtl:-scale-x-100">
      →
    </span>
  );
  return (
    <ol className="grid gap-3 sm:grid-cols-2">
      <li className="space-y-1">
        <Link href={`/verbs/packs/${packId}/table`} data-pack-table={withHints || undefined} className="btn btn-primary w-full">
          <span className="font-bold opacity-80">{t("packs.table.step", { n: 1 })} ·</span> {t("packs.table.title")} {arrow}
        </Link>
        {withHints && (
          <p className="px-2 text-sm text-text-muted">{perfekt ? t("packs.table.stepHintPerfekt") : t("packs.table.stepHint")}</p>
        )}
      </li>
      <li className="space-y-1">
        <Link
          href={{ pathname: "/verbs/practice", query: { pack: packId } }}
          data-pack-practice={withHints || undefined}
          className="btn btn-secondary w-full"
        >
          <span className="font-bold opacity-80">{t("packs.table.step", { n: 2 })} ·</span>{" "}
          {t("packs.table.practiceStep", { total: SESSION_LENGTH })} {arrow}
        </Link>
        {withHints && <p className="px-2 text-sm text-text-muted">{t("packs.passHint", { pass: PACK_PASS, total: SESSION_LENGTH })}</p>}
      </li>
    </ol>
  );
}
