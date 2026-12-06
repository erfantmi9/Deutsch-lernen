"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getVerb, filterVerbs, parseVerbCategory, parseVerbType, parseVerbUsage, sortByUsage } from "@/lib/verbs";
import { getPack, isPerfektPack, neighbours, packVerbs, PACK_PASS } from "@/lib/verbPacks";
import type { VerbPack } from "@/lib/verbPacks";
import { REVIEW_CLEAR, reviewRoundLength } from "@/lib/verbDrill";
import type { VerbEntry } from "@/types/verb";
import { useVerbStore } from "@/stores/verbStore";
import VerbDrill from "./VerbDrill";

/**
 * /verbs/practice: the verb drill. With ?review=1 over the review list (the verbs answered wrongly, see applyResult). With
 * ?pack=… over one verb pack (a round with PACK_PASS correct completes it), else
 * over the list's filters (?type=…&topic=…&usage=…, the same as /verbs). Reading the URL renders on the client only,
 * below the page's Suspense boundary.
 */
export default function VerbPractice() {
  const params = useSearchParams();
  if (params.get("review") === "1") return <ReviewPractice />;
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
      exitLabel={t("packs.backToPack")}
      sentences
      fixedMode={isPerfektPack(pack) ? "perfekt" : undefined}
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
          <p data-pack-result="failed" className="feedback-hint text-center">
            {t("packs.notPassed", { pass: PACK_PASS })}
          </p>
        )
      }
    />
  );
}

/**
 * The review list as a round: only the verbs answered wrongly, all three kinds of question, three questions per verb.
 * The list is read once when the round starts (the drill keeps its pool for the round); "Review the rest" starts a
 * round over what is left.
 */
function ReviewPractice() {
  const t = useTranslations("Verbs");
  const format = useFormatter();
  const wrongVerbIds = useVerbStore((s) => s.wrongVerbIds);
  const reviewHits = useVerbStore((s) => s.reviewHits);
  const [pool, setPool] = useState<VerbEntry[] | null>(null);
  const [round, setRound] = useState(0);
  const listNow = () =>
    useVerbStore
      .getState()
      .wrongVerbIds.map((id) => getVerb(id))
      .filter((v): v is VerbEntry => v !== undefined);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(useVerbStore.persist.rehydrate()).then(() => {
      if (!cancelled) setPool(listNow());
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (pool === null) {
    return (
      <div role="status" className="py-16 text-center text-text-muted">
        {t("loading")}
      </div>
    );
  }
  if (pool.length === 0) {
    return (
      <div data-review-empty className="card-hero mx-auto max-w-xl space-y-4 p-6 text-center">
        <p className="text-4xl" aria-hidden="true">
          🎉
        </p>
        <h1 className="text-2xl font-extrabold">{t("review.emptyTitle")}</h1>
        <p className="text-text-muted">{t("review.emptyBody", { clear: REVIEW_CLEAR })}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/verbs/packs" className="btn btn-primary">
            {t("review.toPacks")}
          </Link>
          <Link href="/verbs" className="btn btn-secondary">
            {t("backToList")}
          </Link>
        </div>
      </div>
    );
  }

  const left = wrongVerbIds.filter((id) => pool.some((v) => v.id === id)).length;
  return (
    <VerbDrill
      key={round}
      pool={pool}
      title={t("review.title")}
      exitHref="/verbs"
      sentences
      roundLength={reviewRoundLength(pool.length)}
      feedbackExtra={(verb, correct) => {
        const hits = reviewHits[verb.id] ?? 0;
        const onList = wrongVerbIds.includes(verb.id);
        if (correct && !onList) {
          return (
            <p data-review-cleared className="font-bold text-success">
              🎉 {t("review.cleared")}
            </p>
          );
        }
        return (
          <p data-review-hits={hits} className="flex items-center gap-2 text-sm">
            <span aria-hidden="true" className="flex gap-1">
              {Array.from({ length: REVIEW_CLEAR }, (_, i) => (
                <span key={i} className={"h-2.5 w-2.5 rounded-full " + (i < hits ? "bg-success" : "bg-border")} />
              ))}
            </span>
            {t("review.hits", { n: hits, clear: REVIEW_CLEAR })}
          </p>
        );
      }}
      summaryExtra={() => (
        <div data-review-result className="card space-y-3 p-4 text-center">
          <p className="font-bold">
            {t("review.result", { cleared: format.number(pool.length - left), left: format.number(left) })}
          </p>
          {wrongVerbIds.length > 0 ? (
            <button
              type="button"
              data-review-rest
              onClick={() => {
                setPool(listNow());
                setRound((r) => r + 1);
              }}
              className="btn btn-primary"
            >
              {t("review.rest", { n: wrongVerbIds.length })}
            </button>
          ) : (
            <p className="feedback-success font-bold">✓ {t("review.allClear")}</p>
          )}
        </div>
      )}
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
