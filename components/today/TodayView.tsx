"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { CourseContent } from "@/lib/course";
import { dateKey } from "@/lib/dateKey";
import type { ReviewCard } from "@/lib/reviewCards";
import { buildQueue, isDue, isNew } from "@/lib/srs";
import { lessonPools } from "@/lib/todayContent";
import { advance, currentQuestion, earlierLesson, isDone, sessionFor } from "@/lib/todaySession";
import type { TodayInput, TodayQuestion, TodaySession } from "@/lib/todaySession";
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
import LessonPicker from "./LessonPicker";
import SentenceStep from "./SentenceStep";

/**
 * /today: one session, one question at a time, nothing to choose. lib/todaySession.ts decides what is asked; this shows
 * it with the question parts of the other screens and saves every answer in their stores. The session itself is saved
 * with each answer (not before the first one, so only opening the page changes nothing on other devices).
 */
export default function TodayView({ cards, content }: { cards: readonly ReviewCard[]; content: CourseContent }) {
  const t = useTranslations("Today");
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState("1970-01-01");

  const lesson = useCourseStore((s) => s.lesson);
  const choice = useCourseStore((s) => s.earlierChoice);
  const finished = useCourseStore((s) => s.finished);
  const saved = useCourseStore((s) => s.session);
  const saveSession = useCourseStore((s) => s.saveSession);
  const earlier = lesson === null ? null : earlierLesson(lesson, finished, choice);

  const cardById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const sentenceById = useMemo(() => new Map(content.sentences.map((s) => [s.id, s])), [content]);
  const pools = useMemo(() => lessonPools(content), [content]);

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
      setToday(dateKey());
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // ---------- the session ----------
  const [session, setSession] = useState<TodaySession | null>(null);
  const sessionRef = useRef<TodaySession | null>(null);
  const show = useCallback((s: TodaySession | null) => {
    sessionRef.current = s;
    setSession(s);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (lesson === null) {
      show(null);
      return;
    }
    const srs = useSrsStore.getState();
    const quiz = useQuizStore.getState();
    const queue = buildQueue(srs.cards, { today, newPerDay: srs.newPerDay, newDoneToday: srs.log[today]?.newCards ?? 0 });
    const input: TodayInput = {
      today,
      lesson,
      earlier,
      dueIds: queue.ids.filter((id) => cardById.has(id)),
      isDue: (id) => {
        const card = srs.cards[id];
        return cardById.has(id) && card !== undefined && (isNew(card) || isDue(card, today));
      },
      // After midnight a session under way keeps the set it was made with.
      daily: quiz.daily?.date === today ? quiz.daily : quiz.todaysSet(),
      pools,
      grammar: useGrammarStore.getState(),
      spokenIds: useSpeakStore.getState().speakPassed,
    };
    // Not saved yet (no answer so far): keep the one on screen.
    const unsaved = sessionRef.current?.answered === 0 ? sessionRef.current : null;
    const next = sessionFor(saved?.date === today ? saved : unsaved, input, Math.random);
    show(next);
    // The last open questions can go away without an answer (cards reviewed elsewhere): that ends the session too.
    if (isDone(next) && !next.finished && next.answered > 0) saveSession(next);
  }, [ready, today, lesson, earlier, saved, cardById, pools, show, saveSession]);

  // Opened again on another day (an installed app is often only hidden): a new day's session, unless one is under way.
  useEffect(() => {
    const onVisible = () => {
      const s = sessionRef.current;
      if (document.visibilityState === "visible" && ready && (!s || s.answered === 0 || isDone(s))) setToday(dateKey());
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [ready]);

  // ---------- one question ----------
  /** Answered and saved, but still on screen with its feedback. */
  const [held, setHeld] = useState<TodayQuestion | null>(null);
  const heldRef = useRef<TodayQuestion | null>(null);
  const [moved, setMoved] = useState(false);
  const question = held ?? (session && currentQuestion(session));

  /** Saves that `q` is answered. False when it already was: a double tap neither records twice nor skips a question. */
  const answer = (q: TodayQuestion): boolean => {
    const s = sessionRef.current;
    if (!s || heldRef.current || currentQuestion(s) !== q) return false;
    heldRef.current = q;
    setHeld(q);
    const next = advance(s);
    show(next);
    saveSession(next);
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
  const partLabel = question ? t(`parts.${question.part}`, { n: question.lesson ?? 0 }) : "";

  const top = (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3">
        <Link
          href="/"
          aria-label={t("close")}
          title={t("close")}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-xl text-text-muted shadow-soft hover:text-text"
        >
          <span aria-hidden="true">✕</span>
        </Link>
        <div className="min-w-0 flex-1">
          <h1 id="today-heading" className="truncate text-lg font-extrabold leading-6">
            {t("title")}
          </h1>
          <p data-today-part={question?.part} className="h-5 truncate text-sm font-bold leading-5 text-primary">
            {partLabel}
          </p>
        </div>
        {question && (
          <p data-today-count className="shrink-0 text-sm font-extrabold tabular-nums">
            <span className="sr-only">{count}</span>
            <span aria-hidden="true" dir="ltr">{`${position} / ${total}`}</span>
          </p>
        )}
      </div>
      <div
        role="progressbar"
        aria-labelledby="today-heading"
        aria-valuemin={0}
        aria-valuemax={total || 1}
        aria-valuenow={session?.answered ?? 0}
        className="h-2 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300"
          style={{ width: total ? `${((session?.answered ?? 0) / total) * 100}%` : "0%" }}
        />
      </div>
    </div>
  );

  let body;
  if (ready && lesson === null) {
    body = (
      <section aria-labelledby="pick-title" className="card space-y-4 p-5 sm:p-6">
        <h2 id="pick-title" className="text-xl font-extrabold">
          {t("pickTitle")}
        </h2>
        <p className="text-text-muted">{t("pickText")}</p>
        <LessonPicker ready />
      </section>
    );
  } else if (!session) {
    body = (
      <p role="status" className="py-24 text-center text-text-muted">
        {t("loading")}
      </p>
    );
  } else if (!question) {
    body = (
      <section data-today-done aria-labelledby="done-title" className="card-hero space-y-4 p-6 text-center">
        <Mascot mood="celebrating" size={120} className="mx-auto" />
        <h2 id="done-title" ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold outline-none">
          {t("doneTitle")}
        </h2>
        <p className="text-text-muted">{t("doneText", { count: total })}</p>
        <Link href="/" className="btn btn-primary">
          {t("toHome")}
        </Link>
      </section>
    );
  } else {
    const q = question;
    const step = { nextLabel, onAnswer: () => answer(q), onNext: () => goOn(q) };
    if (q.kind === "review") {
      body = <ReviewStep card={cardById.get(q.id)!} today={today} progress={count} onAnswer={step.onAnswer} onNext={step.onNext} />;
    } else if (q.kind === "article") {
      body = <ArticleStep word={vocabById.get(q.id)!} {...step} />;
    } else if (q.kind === "grammar") {
      const exercise = pools.get(q.lesson!)!.exercises.find((e) => e.id === q.id)!;
      body = (
        <GrammarQuestion
          exercise={exercise}
          isLast={false}
          focusOnMount={moved}
          onAnswer={(correct) => {
            if (!answer(q)) return;
            const all = content.exercises[exercise.lessonId].map((e) => e.id);
            useGrammarStore.getState().recordResult(exercise.lessonId, exercise.id, correct, all);
          }}
          onNext={step.onNext}
        />
      );
    } else if (q.kind === "word") {
      const topic = content.lessons.find((l) => l.lesson === q.lesson)!.words.find((ids) => ids.includes(q.id))!;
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
    <div className="mx-auto w-full max-w-xl space-y-4">
      {top}
      <div ref={bodyRef} data-today-question={question?.kind} className="space-y-4">
        {body}
      </div>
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
