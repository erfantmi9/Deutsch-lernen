"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { REVIEW_CLEAR } from "@/lib/verbDrill";
import { useVerbStore } from "@/stores/verbStore";

/**
 * "Review my mistakes": the way to /verbs/practice?review=1, with how many verbs are on the review list. Nothing while
 * the list is empty, or before the persisted store has loaded (the static HTML has no card). `primary`: false where the
 * page already has its one main button (/verbs).
 */
export default function VerbReviewCard({ primary = true }: { primary?: boolean }) {
  const t = useTranslations("Verbs.review");
  const count = useVerbStore((s) => s.wrongVerbIds.length);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(useVerbStore.persist.rehydrate()).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!ready || count === 0) return null;

  return (
    <section
      data-verb-review
      aria-labelledby="verb-review-title"
      className="card flex flex-col gap-3 border-warning/40 p-4 sm:flex-row sm:items-center"
    >
      <span aria-hidden="true" className="text-3xl">
        🔁
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <h2 id="verb-review-title" className="font-extrabold">
          {t("cardTitle")}
        </h2>
        <p className="text-sm text-text-muted">{t("cardHint", { n: count, clear: REVIEW_CLEAR })}</p>
      </div>
      <Link href={{ pathname: "/verbs/practice", query: { review: "1" } }} data-review-start className={"btn " + (primary ? "btn-primary" : "btn-secondary")}>
        {t("start")}{" "}
        <span aria-hidden="true" className="rtl:-scale-x-100">
          →
        </span>
      </Link>
    </section>
  );
}
