"use client";

import { useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { nextPackStep } from "@/lib/verbPacks";
import { useVerbStore } from "@/stores/verbStore";
import { filterVerbs, getAvailableCategories, getAvailableTypes, parseVerbCategory, parseVerbType, parseVerbUsage, sortByUsage } from "@/lib/verbs";
import { VERB_USAGES } from "@/types/verb";
import type { VerbCategory, VerbType, VerbUsage } from "@/types/verb";
import VerbCard, { VERB_TYPE_STYLE } from "./VerbCard";
import PageHeader from "./PageHeader";
import VerbsHeader from "./illustrations/headers/VerbsHeader";
import FilterBar from "./ui/FilterBar";
import FilterMenu from "./ui/FilterMenu";
import VerbPackNextCard from "./verbPacks/VerbPackNextCard";
import { useCompletedPacks } from "./verbPacks/useCompletedPacks";
import VerbReviewCard from "./verbPacks/VerbReviewCard";

const USAGE_LEVEL: Record<VerbUsage, number> = { essential: 3, common: 2, useful: 1 };

/**
 * Verb list. The filters live in the URL (?type=…&topic=…&usage=…) so Back and shared links work. Practice has its own
 * focus-mode page, /verbs/practice with the same filters; the old ?practice=1 links are sent there.
 *
 * Reading the URL (useSearchParams) on a static page renders everything below the nearest Suspense boundary on the client
 * only. So the URL is read in this thin wrapper, and the page passes the view with no filter as the Suspense fallback:
 * the static HTML contains the full verb list, and the wrapper applies ?type= / ?practice= once it runs.
 */
export default function VerbsExplorer() {
  const params = useSearchParams();
  return (
    <VerbsExplorerView
      type={parseVerbType(params.get("type"))}
      topic={parseVerbCategory(params.get("topic"))}
      usage={parseVerbUsage(params.get("usage"))}
      practicing={params.get("practice") === "1"}
      urlReady
    />
  );
}

export function VerbsExplorerView({
  type,
  topic = null,
  usage = null,
  practicing,
  urlReady = false,
}: {
  type: VerbType | null;
  topic?: VerbCategory | null;
  usage?: VerbUsage | null;
  practicing: boolean;
  /** Rendered by the wrapper that read the URL, not as the static fallback: marks the swap as done (e2e waits on it). */
  urlReady?: boolean;
}) {
  const t = useTranslations("Verbs");
  const locale = useLocale() as "en" | "fa" | "de";
  const router = useRouter();

  // Verbs the drill got wrong are flagged on their card. Persisted state loads on the client only, after mount.
  const wrongVerbIds = useVerbStore((s) => s.wrongVerbIds);
  useEffect(() => {
    void useVerbStore.persist.rehydrate();
  }, []);
  // The next pack is the page's main button; once every pack is done that is free practice.
  const completed = useCompletedPacks();
  const freeBtn = "btn " + (completed && !nextPackStep(completed, []) ? "btn-primary" : "btn-secondary");
  const wrong = useMemo(() => new Set(wrongVerbIds), [wrongVerbIds]);

  const types = useMemo(() => getAvailableTypes(), []);
  const topics = useMemo(() => getAvailableCategories(), []);
  // Most needed verbs first, so the top of the list (and a practice round) starts with what matters most.
  const visible = useMemo(
    () => sortByUsage(filterVerbs({ type: type ?? undefined, category: topic ?? undefined, usage: usage ?? undefined })),
    [type, topic, usage],
  );

  const query = (ty: VerbType | null, practice: boolean, to: VerbCategory | null = topic, us: VerbUsage | null = usage) => {
    const q: Record<string, string> = {};
    if (ty) q.type = ty;
    if (to) q.topic = to;
    if (us) q.usage = us;
    if (practice) q.practice = "1";
    return q;
  };
  const qs = type ? `?type=${type}` : "";

  // Old links (?practice=1) open the practice page with the same filters.
  useEffect(() => {
    if (practicing) router.replace({ pathname: "/verbs/practice", query: query(type, false) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practicing]);

  // The filters only change what this static page shows, so they go straight into the address bar (replace, so Back
  // leaves the list) and useSearchParams follows: no server round trip, nothing a slow router navigation can drop.
  // The state must be null: Next.js ignores replaceState calls that carry its own history state (__NA).
  const setFilters = (ty: VerbType | null, to: VerbCategory | null, us: VerbUsage | null) => {
    const q = new URLSearchParams(query(ty, false, to, us)).toString();
    window.history.replaceState(null, "", window.location.pathname + (q ? `?${q}` : ""));
  };
  const anyFilter = type !== null || topic !== null || usage !== null;

  return (
    <div className="space-y-4" data-url-ready={urlReady || undefined}>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        illustration={<VerbsHeader size="100%" />}
      />

      <VerbPackNextCard />
      <VerbReviewCard primary={false} />

      {/* Practice over the verbs the filters leave. */}
      <div className="flex">
        {visible.length > 0 ? (
          <Link href={{ pathname: "/verbs/practice", query: query(type, false) }} data-practice-link className={freeBtn}>
            {t("packs.freePractice")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
          </Link>
        ) : (
          <button type="button" disabled className={freeBtn}>
            {t("packs.freePractice")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
          </button>
        )}
      </div>

      <FilterBar count={visible.length}>
        <div className="relative flex items-center gap-2">
          <div className="grid flex-1 grid-cols-3 gap-2 sm:flex sm:flex-none">
            <FilterMenu
              title={t("filterTitles.usage")}
              groupLabel={t("filterByUsage")}
              value={usage}
              onChange={(us) => setFilters(type, topic, us)}
              options={[
                { value: null, label: t("filterAllUsages") },
                ...VERB_USAGES.map((u) => ({ value: u, label: t(`usages.${u}`) })),
              ]}
            />
            <FilterMenu
              title={t("filterTitles.type")}
              groupLabel={t("filterByType")}
              value={type}
              onChange={(ty) => setFilters(ty, topic, usage)}
              options={[
                { value: null, label: t("filterAll") },
                ...types.map((ty) => ({
                  value: ty,
                  label: t(`types.${ty}`),
                  icon: <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${VERB_TYPE_STYLE[ty].dot}`} />,
                })),
              ]}
            />
            <FilterMenu
              title={t("filterTitles.topic")}
              groupLabel={t("filterByTopic")}
              value={topic}
              onChange={(to) => setFilters(type, to, usage)}
              options={[
                { value: null, label: t("filterAllTopics") },
                ...topics.map((c) => ({ value: c, label: t(`categories.${c}`) })),
              ]}
            />
          </div>
          {anyFilter && (
            <button
              type="button"
              onClick={() => setFilters(null, null, null)}
              aria-label={t("clearFilters")}
              title={t("clearFilters")}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-text-muted transition hover:bg-danger-soft hover:text-danger"
            >
              <span aria-hidden="true">✕</span>
            </button>
          )}
        </div>
      </FilterBar>

      {visible.length === 0 && (
        <div className="card space-y-3 p-5">
          <p className="text-text-muted">{t("empty")}</p>
          <button
            type="button"
            onClick={() => setFilters(null, null, null)}
            className="btn btn-secondary"
          >
            {t("filterAll")}
          </button>
        </div>
      )}

      {/* Grouped by how much the learner needs them: the headers carry the usage level, so the cards don't have to. */}
      {VERB_USAGES.map((u, gi) => {
        const group = visible.filter((v) => v.usage === u);
        if (group.length === 0) return null;
        return (
          <section key={u} aria-labelledby={`verbs-${u}`} className={gi > 0 ? "space-y-3 pt-4" : "space-y-3"}>
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 px-1">
              <div className="min-w-0">
                <h2 id={`verbs-${u}`} className="flex items-center gap-2 text-xl font-extrabold">
                  <span aria-hidden="true" className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className={"h-2 w-2 rounded-full " + (i < USAGE_LEVEL[u] ? "bg-brand" : "bg-border")} />
                    ))}
                  </span>
                  {t(`usages.${u}`)}
                  <span className="text-sm font-bold text-text-muted">{t("verbCount", { count: group.length })}</span>
                </h2>
                <p className="text-sm text-text-muted">{t(`usageGroups.${u}`)}</p>
              </div>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.map((v) => (
                <li key={v.id}>
                  <VerbCard verb={v} href={`/verbs/${v.id}${qs}`} locale={locale} needsPractice={wrong.has(v.id)} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
