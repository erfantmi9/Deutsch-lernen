"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { nextPackStep, packNumber, VERB_PACKS } from "@/lib/verbPacks";
import { useVerbStore } from "@/stores/verbStore";
import { useCompletedPacks } from "./useCompletedPacks";

/**
 * On the verb list: "what do I do now?", with the page's one main button. It opens the next unfinished step of the next
 * pack (the table, then the practice). Before the store has loaded it shows pack 1, so the static HTML already has a
 * useful card; the button has the same size for every pack.
 */
export default function VerbPackNextCard() {
  const t = useTranslations("Verbs");
  const completed = useCompletedPacks();
  const tablesDone = useVerbStore((s) => s.tablesDone);
  const next = nextPackStep(completed ?? [], completed ? tablesDone : []);
  const done = completed?.length ?? 0;
  const title = next && t(`packs.items.${next.pack.id}.title`);

  return (
    <section aria-labelledby="pack-next-title" data-pack-next className="card space-y-3 border-primary p-4">
      <div className="min-w-0">
        <h2 id="pack-next-title" className="text-sm font-bold text-text-muted">
          {t("packs.openPacks")}
          {completed && done > 0 && <> · {t("packs.progress", { done, total: VERB_PACKS.length })}</>}
        </h2>
        {next ? (
          <p className="truncate font-extrabold">
            {t("packs.packNumber", { n: packNumber(next.pack) })} · {t("packs.table.step", { n: next.step === "table" ? 1 : 2 })}:{" "}
            {next.step === "table" ? t("packs.table.title") : t("packs.practicePack")}
          </p>
        ) : (
          <p className="font-extrabold">✓ {t("packs.allDone")}</p>
        )}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        {next && (
          <Link href={next.href} data-pack-start className="btn btn-primary min-w-0 sm:w-96">
            <span className="truncate">{t("packs.continue", { pack: title! })}</span>
            <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
          </Link>
        )}
        <Link href="/verbs/packs" className="btn btn-secondary">
          {t("packs.allPacks")}
        </Link>
      </div>
    </section>
  );
}
