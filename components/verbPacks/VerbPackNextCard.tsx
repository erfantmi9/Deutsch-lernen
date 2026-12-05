"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { nextPack, packNumber, VERB_PACKS } from "@/lib/verbPacks";
import { useCompletedPacks } from "./useCompletedPacks";

/**
 * On the verb list: "what do I do now?". The suggested next pack (or "all done") with a Start button and a link to
 * all packs. Before the store has loaded it shows pack 1, so the static HTML already has a useful card.
 */
export default function VerbPackNextCard() {
  const t = useTranslations("Verbs");
  const completed = useCompletedPacks();
  const pack = nextPack(completed ?? []);
  const done = completed?.length ?? 0;

  return (
    <section aria-labelledby="pack-next-title" data-pack-next className="card flex flex-col gap-3 border-primary p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <h2 id="pack-next-title" className="text-sm font-bold text-text-muted">
          {t("packs.openPacks")}
          {completed && done > 0 && <> · {t("packs.progress", { done, total: VERB_PACKS.length })}</>}
        </h2>
        {pack ? (
          <p className="font-extrabold">
            {t("packs.packNumber", { n: packNumber(pack) })}: {t(`packs.items.${pack.id}.title`)}
          </p>
        ) : (
          <p className="font-extrabold">✓ {t("packs.allDone")}</p>
        )}
      </div>
      {/* Phone: text on top, the two buttons side by side under it. */}
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Link href="/verbs/packs" className={"btn btn-secondary" + (pack ? "" : " col-span-2")}>
          {t("packs.allPacks")}
        </Link>
        {pack && (
          <Link href={`/verbs/packs/${pack.id}`} data-pack-start className="btn btn-primary">
            {t("packs.start")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
          </Link>
        )}
      </div>
    </section>
  );
}
