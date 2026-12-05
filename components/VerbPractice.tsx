"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { filterVerbs, parseVerbCategory, parseVerbType, parseVerbUsage, sortByUsage } from "@/lib/verbs";
import { getPack, neighbours, packVerbs, PACK_PASS } from "@/lib/verbPacks";
import type { VerbPack } from "@/lib/verbPacks";
import { useVerbStore } from "@/stores/verbStore";
import VerbDrill from "./VerbDrill";

/**
 * /verbs/practice: the verb drill. With ?pack=… over one verb pack (a round with PACK_PASS correct completes it), else
 * over the list's filters (?type=…&topic=…&usage=…, the same as /verbs). Reading the URL renders on the client only,
 * below the page's Suspense boundary.
 */
export default function VerbPractice() {
  const params = useSearchParams();
  const pack = getPack(params.get("pack"));
  if (pack) return <PackPractice pack={pack} />;
  return <FilterPractice params={params} />;
}

function PackPractice({ pack }: { pack: VerbPack }) {
  const t = useTranslations("Verbs");
  const pool = useMemo(() => packVerbs(pack), [pack]);
  const completePack = useVerbStore((s) => s.completePack);
  const title = t(`packs.items.${pack.id}.title`);
  const { next } = neighbours(pack);

  return (
    <VerbDrill
      pool={pool}
      title={title}
      exitHref={`/verbs/packs/${pack.id}`}
      onRoundEnd={(correct) => {
        if (correct >= PACK_PASS) completePack(pack.id);
      }}
      summaryExtra={(correct) =>
        correct >= PACK_PASS ? (
          <div data-pack-result="passed" className="feedback-success space-y-3 text-center">
            <p className="font-bold">✓ {t("packs.passed", { title })}</p>
            {next && (
              <Link href={`/verbs/packs/${next.id}`} className="btn btn-primary">
                {t("packs.nextPack")}: {t(`packs.items.${next.id}.title`)}{" "}
                <span aria-hidden="true" className="rtl:-scale-x-100">
                  →
                </span>
              </Link>
            )}
          </div>
        ) : (
          <div data-pack-result="failed" className="space-y-2 text-center">
            <p className="feedback-hint">{t("packs.notPassed", { pass: PACK_PASS })}</p>
            <Link href={`/verbs/packs/${pack.id}`} className="btn-ghost">
              {t("packs.backToPack")}
            </Link>
          </div>
        )
      }
    />
  );
}

function FilterPractice({ params }: { params: URLSearchParams }) {
  const t = useTranslations("Verbs");
  const type = parseVerbType(params.get("type"));
  const topic = parseVerbCategory(params.get("topic"));
  const usage = parseVerbUsage(params.get("usage"));
  const pool = useMemo(
    () => sortByUsage(filterVerbs({ type: type ?? undefined, category: topic ?? undefined, usage: usage ?? undefined })),
    [type, topic, usage],
  );

  const q = new URLSearchParams();
  if (type) q.set("type", type);
  if (topic) q.set("topic", topic);
  if (usage) q.set("usage", usage);
  const exitHref = `/verbs${q.size ? `?${q}` : ""}`;

  if (pool.length === 0) {
    return (
      <div className="space-y-4 py-12 text-center">
        <p className="text-text-muted">{t("empty")}</p>
        <Link href={exitHref} className="btn btn-secondary">
          {t("backToList")}
        </Link>
      </div>
    );
  }
  return <VerbDrill pool={pool} exitHref={exitHref} />;
}
