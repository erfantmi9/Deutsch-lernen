"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { CourseContent } from "@/lib/course";
import { dateKey } from "@/lib/dateKey";
import type { ReviewCard } from "@/lib/reviewCards";
import { buildQueue, isDue, isNew } from "@/lib/srs";
import { unitPools } from "@/lib/todayContent";
import { advance, buildSkipTest, currentQuestion, isDone, sessionFor, TEST_PASS, todayState } from "@/lib/todaySession";
import type { TodayInput, TodayQuestion, TodaySession } from "@/lib/todaySession";
import { isUnit } from "@/lib/unitProgress";
import { vocabById } from "@/lib/vocab";
import { ensureCourseHydrated, useCourseStore } from "@/stores/courseStore";
import { useGrammarStore } from "@/stores/grammarStore";
import { useQuizStore } from "@/stores/quizStore";
import { useSpeakStore } from "@/stores/speakStore";
import { ensureSrsHydrated, useSrsStore } from "@/stores/srsStore";
import type { Article } from "@/types/vocab";
import Mascot from "../illustrations/Mascot";
import GrammarQuestion from "../questions/GrammarQuestion";
import ReviewQuestion from "../questions/ReviewQuestion";
import { ArticleStep, WordStep } from "./ChoiceSteps";
import SentenceStep from "./SentenceStep";
import { useUnitName } from "./useUnitName";

const QUIET_LINK = "inline-flex min-h-11 items-center text-sm font-bold text-text-muted underline";

/**
 * /today: one session, one question at a time, nothing to choose. lib/todaySession.ts decides what is asked; this shows
 * it with the question parts of the other screens and saves every answer in their stores. The session itself is saved
 * with each answer (not before the first one, so only opening the page changes nothing on other devices).
 *
 * /today             today's session, for the current unit
 * /today?unit=5      practice of a unit from the list; ?unit=all mixes them. The same as /today for the current unit
 *                    while today's session is not done, else one more round.
 * /today?unit=5&test the skip test
 */
export default function TodayView(props: Content) {
  return (
    <Suspense fallback={<Loading />}>
      <TodayFromUrl {...props} />
    </Suspense>
  );
}

interface Content {
  cards: readonly ReviewCard[];
  content: CourseContent;
}
type Target = number | null | "current";

function TodayFromUrl(props: Content) {
  const params = useSearchParams();
  const [round, setRound] = useState(0);
  const raw = params.get("unit");
  const unit = Number(raw);
  const target: Target = raw === "all" ? null : raw !== null && isUnit(unit) ? unit : "current";
  const test = params.has("test") && typeof target === "number";
  // A key per session: another round or unit starts from a clean state.
  return <Session key={`${target}-${test}-${round}`} {...props} target={target} test={test} onAgain={() => setRound(round + 1)} />;
}

function Session({
  cards,
  content,
  target,
  test,
  onAgain,
}: Content & {
  target: Target;
  test: boolean;
  /** One more round of what this URL opens. */
  onAgain: () => void;
}) {
  const t = useTranslations("Today");
  const unitName = useUnitName();
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState("1970-01-01");

  const current = useCourseStore((s) => s.unit);
  const completed = useCourseStore((s) => s.completed);
  // Decided once, when the page opens: finishing the session must not turn it into another one.
  const [slot, setSlot] = useState<"session" | "extra">("session");
  const [onPath, setOnPath] = useState(true);
  const unit = target === "current" || slot === "session" ? current : target;
  const saved = useCourseStore((s) => s[slot]);
  const saveSession = useCourseStore((s) => s.saveSession);

  const cardById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const sentenceById = useMemo(() => new Map(content.sentences.map((s) => [s.id, s])), [content]);
  const pools = useMemo(() => unitPools(content), [content]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      ensureCourseHydrated(),
      ensureSrsHydrated(),
      useQuizStore.persist.rehydrate(),
      useGrammarStore.persist.rehydrate(),
      useSpeakStore.persist.rehydrate(),
    ]).then(() => {
      if (cancelled) return;
      const now = dateKey();
      const course = useCourseStore.getState();
      const path = target === "current" || target === course.unit;
      setOnPath(path);
      setSlot(target === "current" || (path && todayState(course.session, now) !== "done") ? "session" : "extra");
      setToday(now);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [target]);

  // ---------- the session ----------
  const [session, setSession] = useState<TodaySession | null>(null);
  const sessionRef = useRef<TodaySession | null>(null);
  const show = useCallback((s: TodaySession | null) => {
    sessionRef.current = s;
    setSession(s);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (test) {
      if (!sessionRef.current) show(buildSkipTest(target as number, today, pools, Math.random));
      return;
    }
    // An extra round that is done stays on screen; opened anew it is a new one.
    if (slot === "extra" && sessionRef.current && isDone(sessionRef.current)) return;
    const stored = slot === "session" || (saved && saved.unit === unit && !isDone(saved)) ? saved : null;
    const srs = useSrsStore.getState();
    const quiz = useQuizStore.getState();
    const queue = buildQueue(srs.cards, { today, newPerDay: srs.newPerDay, newDoneToday: srs.log[today]?.newCards ?? 0 });
    const input: TodayInput = {
      today,
      unit,
      completed,
      dueIds: queue.ids.filter((id) => cardById.has(id)),
      isDue: (id) => {
        const card = srs.cards[id];
        return cardById.has(id) && card !== undefined && (isNew(card) || isDue(card, today));
      },
      // After midnight a session under way keeps the set it was made with.
      daily: quiz.daily?.date === today ? quiz.daily : quiz.todaysSet(),
      pools,
      grammar: useGrammarStore.getState(),
      missedWordIds: Object.values(srs.cards).filter((c) => c.lapses > 0 || c.reps === 0).map((c) => c.id),
      spokenIds: useSpeakStore.getState().speakPassed,
    };
    // Not saved yet (no answer so far): keep the one on screen.
    const unsaved = sessionRef.current?.answered === 0 ? sessionRef.current : null;
    const next = sessionFor(stored?.date === today ? stored : unsaved, input, Math.random);
    show(next);
    // The last open questions can go away without an answer (cards reviewed elsewhere): that ends the session too.
    if (isDone(next) && !next.finished && next.answered > 0) saveSession(next, slot);
  }, [ready, today, unit, completed, saved, slot, test, target, cardById, pools, show, saveSession]);

  // Opened again on another day (an installed app is often only hidden): a new day's session, unless one is under way.
  useEffect(() => {
    const onVisible = () => {
      const s = sessionRef.current;
      if (document.visibilityState === "visible" && ready && !test && (!s || s.answered === 0 || isDone(s))) setToday(dateKey());
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [ready, test]);

  // ---------- one question ----------
  /** Answered and saved, but still on screen with its feedback. */
  const [held, setHeld] = useState<TodayQuestion | null>(null);
  const heldRef = useRef<TodayQuestion | null>(null);
  const [moved, setMoved] = useState(false);
  const right = useRef(0);
  const question = held ?? (session && currentQuestion(session));

  /** Saves that `q` is answered. False when it already was: a double tap neither records twice nor skips a question. */
  const answer = (q: TodayQuestion, correct = true): boolean => {
    const s = sessionRef.current;
    if (!s || heldRef.current || currentQuestion(s) !== q) return false;
    heldRef.current = q;
    setHeld(q);
    const next = advance(s);
    show(next);
    if (correct) right.current++;
    if (!test) saveSession(next, slot);
    else if (isDone(next) && right.current >= TEST_PASS) useCourseStore.getState().completeUnit(target as number);
    return true;
  };
  const goOn = (q: TodayQuestion) => {
    if (heldRef.current !== q) return;
    heldRef.current = null;
    setHeld(null);
    setMoved(true);
  };

  // The next question: from the top, and the focus stays in the exercise when the button it was on went away.
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const done = session !== null && question === null;
  const kind = question?.kind;
  useEffect(() => {
    if (!moved) return;
    if (kind !== "grammar") window.scrollTo({ top: 0 });
    if (done) headingRef.current?.focus({ preventScroll: true });
    else if (document.activeElement === document.body) {
      bodyRef.current?.querySelector<HTMLElement>("[data-action-button]")?.focus({ preventScroll: true });
    }
  }, [moved, done, kind, question]);

  const total = session?.questions.length ?? 0;
  const position = session ? Math.min(total, session.answered + (held ? 0 : 1)) : 0;
  const count = t("count", { current: position, total });
  const nextLabel = position === total ? t("finish") : t("next");
  const partLabel = question ? (question.part === "unit" ? unitName(question.unit) : t(`parts.${question.part}`, { unit: unitName(question.unit) })) : "";

  let body;
  if (!session) return <Loading />;
  if (!question) {
    const passed = right.current >= TEST_PASS;
    body = (
      <section data-today-done={test ? (passed ? "passed" : "failed") : ""} aria-labelledby="done-title" className="card-hero space-y-4 p-6 text-center">
        <Mascot mood={test && !passed ? "waving" : "celebrating"} size={120} className="mx-auto" />
        <h2 id="done-title" ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold outline-none">
          {test ? t(passed ? "test.passedTitle" : "test.failedTitle") : t("doneTitle")}
        </h2>
        <p className="text-text-muted">
          {test
            ? t(passed ? "test.passedText" : "test.failedText", { right: right.current, total, pass: TEST_PASS, unit: unitName(target as number) })
            : t("doneText", { count: total })}
        </p>
        <Link href="/" className="btn btn-primary">
          {t("toHome")}
        </Link>
        {!test && (
          <p>
            <Link href={`/today?unit=${(onPath ? current : unit) ?? "all"}`} onClick={onAgain} data-one-more className={QUIET_LINK}>
              {t("oneMore")}
            </Link>
          </p>
        )}
      </section>
    );
  } else {
    const q = question;
    const step = { nextLabel, onAnswer: (correct: boolean) => answer(q, correct), onNext: () => goOn(q) };
    if (q.kind === "review") {
      body = <ReviewStep card={cardById.get(q.id)!} today={today} progress={count} onAnswer={() => answer(q)} onNext={step.onNext} />;
    } else if (q.kind === "article") {
      body = <ArticleStep word={vocabById.get(q.id)!} {...step} />;
    } else if (q.kind === "grammar") {
      const exercise = pools.get(q.unit!)!.exercises.find((e) => e.id === q.id)!;
      body = (
        <GrammarQuestion
          exercise={exercise}
          isLast={false}
          focusOnMount={moved}
          onAnswer={(correct) => {
            if (!answer(q, correct)) return;
            const all = content.exercises[exercise.lessonId].map((e) => e.id);
            useGrammarStore.getState().recordResult(exercise.lessonId, exercise.id, correct, all);
          }}
          onNext={step.onNext}
        />
      );
    } else if (q.kind === "word") {
      const topic = content.units.find((u) => u.unit === q.unit)!.words.find((ids) => ids.includes(q.id))!;
      body = <WordStep card={cardById.get(q.id)!} pool={topic.map((id) => cardById.get(id)!)} seed={session.date} {...step} />;
    } else {
      body = (
        <SentenceStep
          key={q.id}
          sentence={sentenceById.get(q.id)!}
          nextLabel={nextLabel}
          onSaid={() => answer(q)}
          onNext={() => {
            answer(q); // not said (no microphone): the question is done all the same
            goOn(q);
          }}
        />
      );
    }
  }

  return (
    <Frame
      title={test ? t("test.title") : t("title")}
      close={test ? t("test.close") : t("close")}
      part={question?.part}
      partLabel={partLabel}
      answered={session.answered}
      total={total}
      counter={
        question && (
          <p data-today-count className="shrink-0 text-sm font-extrabold tabular-nums">
            <span className="sr-only">{count}</span>
            <span aria-hidden="true" dir="ltr">{`${position} / ${total}`}</span>
          </p>
        )
      }
    >
      <div ref={bodyRef} data-today-question={question?.kind} className="space-y-4">
        {body}
      </div>
    </Frame>
  );
}

function Loading() {
  const t = useTranslations("Today");
  return (
    <Frame title={t("title")} close={t("close")} partLabel="" answered={0} total={0}>
      <p role="status" className="py-24 text-center text-text-muted">
        {t("loading")}
      </p>
    </Frame>
  );
}

/** Close, title, what this part is about, the count and the progress bar; the question below. */
function Frame({
  title,
  close,
  part,
  partLabel,
  answered,
  total,
  counter,
  children,
}: {
  title: string;
  close: string;
  part?: string;
  partLabel: string;
  answered: number;
  total: number;
  counter?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <div className="space-y-1.5">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label={close}
            title={close}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-xl text-text-muted shadow-soft hover:text-text"
          >
            <span aria-hidden="true">✕</span>
          </Link>
          <div className="min-w-0 flex-1">
            <h1 id="today-heading" className="truncate text-lg font-extrabold leading-6">
              {title}
            </h1>
            <p data-today-part={part} className="h-5 truncate text-sm font-bold leading-5 text-primary">
              {partLabel}
            </p>
          </div>
          {counter}
        </div>
        <div
          role="progressbar"
          aria-labelledby="today-heading"
          aria-valuemin={0}
          aria-valuemax={total || 1}
          aria-valuenow={answered}
          className="h-2 overflow-hidden rounded-full bg-surface-2"
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: total ? `${(answered / total) * 100}%` : "0%" }} />
        </div>
      </div>
      {children}
    </div>
  );
}

/** One due card. Grading it is the answer and goes straight to the next question, as on /review. */
function ReviewStep({
  card,
  today,
  progress,
  onAnswer,
  onNext,
}: {
  card: ReviewCard;
  today: string;
  progress: string;
  onAnswer: () => boolean;
  onNext: () => void;
}) {
  const srsCard = useSrsStore((s) => s.cards[card.id]);
  const grade = useSrsStore((s) => s.grade);
  const [turned, setTurned] = useState<{ id: string; article: Article | null } | null>(null);
  const current = turned?.id === card.id ? turned : null;
  if (!srsCard) return null;
  return (
    <ReviewQuestion
      card={card}
      srsCard={srsCard}
      today={today}
      progress={progress}
      flipped={current !== null}
      article={current?.article ?? null}
      repeats={false}
      onFlip={() => setTurned({ id: card.id, article: null })}
      onArticle={(article) => setTurned({ id: card.id, article })}
      onGrade={(g) => {
        if (!onAnswer()) return;
        grade(card.id, g);
        onNext();
      }}
    />
  );
}
