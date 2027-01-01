"use client";

import { useCallback, useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { gradeAllowed } from "@/lib/articleTraining";
import type { ReviewCard } from "@/lib/reviewCards";
import { GRADES, previewInterval } from "@/lib/srs";
import type { Grade, SrsCard } from "@/lib/srs";
import type { Article } from "@/types/vocab";
import CardFront from "../CardFront";
import SpeakButton from "../SpeakButton";
import StickyActionBar from "../ui/StickyActionBar";

type Locale = "en" | "fa" | "de";

const GRADE_STYLE: Record<Grade, string> = {
  again: "btn border border-danger bg-danger-soft text-danger",
  hard: "btn btn-secondary",
  good: "btn btn-primary",
  easy: "btn border border-success bg-success-soft text-success",
};

const ARTICLES: readonly Article[] = ["der", "die", "das"];
// Full static class strings so Tailwind's JIT can see them.
const CANDY: Record<Article, string> = { der: "candy candy-der", die: "candy candy-die", das: "candy candy-das" };

/** "Kopf" for "der Kopf": the front of a noun card, which must not give its article away. */
const nounOf = (card: ReviewCard) => card.front.replace(/^(der|die|das) /, "");

/**
 * One review card with its bar: think (nouns: choose der/die/das), see the answer, grade it. Shared by /review and
 * /today. Keep it mounted from card to card: the bar's button stays the same node, so focus never drops.
 */
export default function ReviewQuestion({
  card,
  srsCard,
  today,
  progress,
  flipped,
  article,
  paused = false,
  repeats = true,
  onFlip,
  onArticle,
  onGrade,
}: {
  card: ReviewCard;
  srsCard: SrsCard;
  today: string;
  /** "Card 3 of 10": what the bar says until the answer shows. */
  progress: string;
  flipped: boolean;
  /** The article chosen for this card; null before the choice, and on cards that do not ask for one. */
  article: Article | null;
  /** A dialog is open: no keyboard shortcuts for the article. */
  paused?: boolean;
  /** A missed card comes back at the end of the session: say so. */
  repeats?: boolean;
  onFlip: () => void;
  /** Also shows the answer. */
  onArticle: (article: Article) => void;
  /** Only called with a grade that gradeAllowed() permits. */
  onGrade: (grade: Grade) => void;
}) {
  const t = useTranslations("Review");
  const locale = useLocale() as Locale;
  const tr = locale === "de" ? "en" : locale;
  const primaryRef = useRef<HTMLButtonElement>(null);
  const againRef = useRef<HTMLButtonElement>(null);

  /** The article of the card on screen, while it still has to be chosen. */
  const asked = flipped ? undefined : card.article;

  /** Shows the answer. The der/die/das buttons go away, so focus moves to the grade that is likely next. */
  const chooseArticle = useCallback(
    (a: Article) => {
      if (!asked) return;
      onArticle(a);
      (a === asked ? primaryRef : againRef).current?.focus({ preventScroll: true });
    },
    [asked, onArticle],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // A held key must not choose the article and then grade the card (or press the button that just got the focus).
      if (e.repeat && ["1", "2", "3", "4", "Enter"].includes(e.key)) {
        e.preventDefault();
        return;
      }
      if (asked) {
        const a = ARTICLES[["1", "2", "3"].indexOf(e.key)];
        if (a && !paused) chooseArticle(a);
        return;
      }
      if (e.key === " " && !flipped) {
        e.preventDefault();
        onFlip();
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        const g = GRADES[Number(e.key) - 1];
        if (gradeAllowed(g, article, card.article)) onGrade(g);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asked, flipped, article, card, paused, chooseArticle, onFlip, onGrade]);

  const exampleTr = card.example?.[tr];
  const canGrade = (g: Grade) => flipped && gradeAllowed(g, article, card.article);
  const articleWrong = article !== null && article !== card.article;
  const intervalOf = (g: Grade) => t("nextIn", { days: previewInterval(srsCard, g, today) });
  const gradeLabel = (g: Grade) => (
    <span className="flex flex-col items-center leading-tight">
      <span>
        <span aria-hidden="true" className="me-1 text-xs opacity-70">
          {GRADES.indexOf(g) + 1}
        </span>
        {t(`grades.${g}`)}
      </span>
      <span className="text-xs font-semibold opacity-80">{intervalOf(g)}</span>
    </span>
  );
  // Again, Hard and Easy sit around the primary button (Show answer, then Good). They stay mounted, aria-disabled
  // until the answer shows, so nothing appears or vanishes under the finger.
  const gradeButton = (g: Grade) => (
    <button
      key={g}
      ref={g === "again" ? againRef : undefined}
      type="button"
      data-grade={g}
      aria-disabled={!canGrade(g)}
      aria-label={t("gradeAria", { grade: t(`grades.${g}`), interval: intervalOf(g) })}
      onClick={() => {
        if (!canGrade(g)) return;
        onGrade(g);
        primaryRef.current?.focus();
      }}
      className={
        GRADE_STYLE[g] +
        " min-w-0 flex-1 px-2 py-1 text-sm aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:translate-y-0"
      }
    >
      {gradeLabel(g)}
    </button>
  );
  return (
    <>
      <section aria-label={t("cardAria")} className="card-hero space-y-5 p-6 text-center sm:p-8">
        <div className="space-y-1">
          <p className="eyebrow">{t("front")}</p>
          <div className="flex items-center justify-center gap-3">
            {/* A noun stays without its article here, also once it is shown below: nothing moves. */}
            {card.article ? (
              <bdi dir="ltr" lang="de" className="text-3xl font-extrabold sm:text-4xl">
                {nounOf(card)}
              </bdi>
            ) : (
              <CardFront card={card} className="text-3xl sm:text-4xl" />
            )}
            <SpeakButton text={asked ? nounOf(card) : card.front} compact />
          </div>
        </div>

        {/* Reserved: revealing the answer never moves the card or the page. Noun cards also show the article's verdict,
            which wraps on phones for long nouns. */}
        <div data-review-answer className={"space-y-3 border-t border-border pt-5 " + (card.article ? "min-h-64 sm:min-h-52" : "min-h-48")}>
          {flipped ? (
            <>
              {article ? (
                <p data-article-verdict className={"font-extrabold " + (articleWrong ? "text-danger" : "text-success")}>
                  <span aria-hidden="true">{articleWrong ? "✗" : "✓"}</span> {t(articleWrong ? "articleWrong" : "articleRight")}{" "}
                  <span className="text-text">
                    <CardFront card={card} className="text-lg" />
                  </span>
                </p>
              ) : (
                <p className="eyebrow">{t("answer")}</p>
              )}
              <p lang={tr} className="text-2xl font-extrabold">
                {card.translations[tr]}
              </p>
              {card.detail && (
                <p className="text-text-muted">
                  <bdi dir="ltr" lang="de">
                    {card.detail}
                  </bdi>
                </p>
              )}
              {card.example && (
                <p className="text-sm">
                  <bdi dir="ltr" lang="de" className="font-semibold">
                    {card.example.de}
                  </bdi>
                  {exampleTr && (
                    <span lang={tr} className="block text-text-muted">
                      {exampleTr}
                    </span>
                  )}
                </p>
              )}
            </>
          ) : card.article ? (
            <>
              <p className="pt-3 text-sm font-semibold text-text-muted">{t("articlePrompt")}</p>
              <div role="group" aria-label={t("articlePrompt")} className="grid grid-cols-3 gap-3">
                {ARTICLES.map((a, i) => (
                  <button key={a} type="button" onClick={() => chooseArticle(a)} aria-label={`${a} (${i + 1})`} className={CANDY[a]}>
                    <span aria-hidden="true" className="candy-key">
                      {i + 1}
                    </span>
                    <bdi dir="ltr" lang="de">
                      {a}
                    </bdi>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="pt-8 text-sm text-text-muted">{t("thinkFirst")}</p>
          )}
        </div>
      </section>

      <p className="hidden text-center text-xs text-text-muted sm:block">
        {asked ? t("articleKeyboardHint") : articleWrong ? t("articleWrongHint") : !flipped ? t("keyboardHint") : repeats ? t("againHint") : "\u00a0"}
      </p>

      {/* The bar status is the page's single live region: the progress, then the answer once it is shown. */}
      <StickyActionBar
        ref={primaryRef}
        label={flipped ? gradeLabel("good") : t("showAnswer")}
        onAction={flipped ? () => onGrade("good") : onFlip}
        disabled={asked !== undefined || (flipped && !canGrade("good"))}
        status={
          asked ? (
            `${progress} · ${t("articleChoose")}`
          ) : flipped ? (
            <>
              {article && (
                <>
                  {t(articleWrong ? "articleWrong" : "articleRight")}{" "}
                  <bdi dir="ltr" lang="de">
                    {card.front}
                  </bdi>
                  {" · "}
                </>
              )}
              {t("answerStatus", { answer: card.translations[tr] })}
            </>
          ) : (
            progress
          )
        }
        secondary={GRADES.slice(0, 2).map(gradeButton)}
        trailing={gradeButton("easy")}
      />
    </>
  );
}
