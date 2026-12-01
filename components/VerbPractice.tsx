"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { filterVerbs, parseVerbCategory, parseVerbType, parseVerbUsage, sortByUsage } from "@/lib/verbs";
import VerbDrill from "./VerbDrill";

/**
 * /verbs/practice: the verb drill over the list's filters (?type=…&topic=…&usage=…, the same as /verbs). Reading the
 * URL renders on the client only, below the page's Suspense boundary.
 */
export default function VerbPractice() {
  const t = useTranslations("Verbs");
  const params = useSearchParams();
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
