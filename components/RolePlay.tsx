"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { buildRolePlayChoices, sameSentence, shuffleTiles, tileWords } from "@/lib/rolePlay";
import { play } from "@/lib/player";
import { stopSpeaking } from "@/lib/speech";
import { useDialogueStore } from "@/stores/dialogueStore";
import type { DialogueLine } from "@/types/dialogue";
import Mascot from "./illustrations/Mascot";
import SpeakButton from "./SpeakButton";
import SpeakerAvatar from "./SpeakerAvatar";
import StickyActionBar from "./ui/StickyActionBar";

type Locale = "en" | "fa" | "de";
/** choose: pick the reply out of three. build: put the reply's words in order. */
export type RolePlayLevel = "choose" | "build";
const LEVELS: readonly RolePlayLevel[] = ["choose", "build"];

interface Round {
  role: string;
  level: RolePlayLevel;
  choices: Record<number, string[]>;
  /** Build: each own line's tiles, in the order they are shown (indices into tileWords(line)). */
  tiles: Record<number, number[]>;
  /** Indices of the lines the learner has to answer. */
  mine: number[];
}

/**
 * The learner plays one speaker. The other speaker's lines appear by themselves and are heard in their recorded voice;
 * at every own line the learner sees what they want to say (in their language) and answers in German: by picking the
 * reply out of three (one of the wrong ones is the same character's line from elsewhere in the scene), or by putting
 * its words in order. Once answered, the right line joins the chat and is heard too.
 *
 * Layout: the chat scrolls; the answer panel sits sticky right above the StickyActionBar, and every new line is
 * scrolled into view above that panel. The bar status is the screen's single live region.
 */
export default function RolePlay({
  dialogueId,
  lines,
  speakers,
  pool,
  audio = [],
  phoneSpeaker,
}: {
  dialogueId: string;
  lines: DialogueLine[];
  speakers: string[];
  pool: string[];
  /** Recorded clip of each line (null: the browser voice). */
  audio?: readonly (string | null)[];
  phoneSpeaker?: string;
}) {
  const t = useTranslations("Dialogues.roleplay");
  const locale = useLocale() as Locale;
  const translationLocale = locale === "de" ? "en" : locale;
  const recordRolePlay = useDialogueStore((s) => s.recordRolePlay);

  const [level, setLevel] = useState<RolePlayLevel>("choose");
  const [sound, setSound] = useState(true);
  const [round, setRound] = useState<Round | null>(null);
  const [step, setStep] = useState(0);
  /** The answer given: the picked choice, or the built sentence once checked. */
  const [picked, setPicked] = useState<string | null>(null);
  /** Build: the tiles placed so far (indices into tileWords(line)). */
  const [built, setBuilt] = useState<number[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  // Same-tick double click / double Enter guard (state updates are async, a ref is not).
  const answered = useRef(false);
  const chatRef = useRef<HTMLOListElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const choicesRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLHeadingElement>(null);
  const focusAfter = useRef<"action" | "choice" | "summary" | null>(null);
  const heard = useRef(0);
  /** A round just started: bring the scene's title to the top first (the role buttons may have been far down). */
  const toTop = useRef(false);

  const speakerIndex = (name: string): 0 | 1 => (speakers.indexOf(name) === 1 ? 1 : 0);
  const fx = (line: DialogueLine) => (line.speaker === phoneSpeaker ? ("phone" as const) : ("dry" as const));

  const start = (role: string, lvl: RolePlayLevel = level) => {
    stopSpeaking();
    heard.current = 0;
    const mine = lines.flatMap((l, i) => (l.speaker === role ? [i] : []));
    setRound({
      role,
      level: lvl,
      choices: buildRolePlayChoices(lines, role, pool, Math.random),
      tiles: Object.fromEntries(mine.map((i) => [i, shuffleTiles(tileWords(lines[i].de), Math.random)])),
      mine,
    });
    setStep(0);
    setPicked(null);
    setBuilt([]);
    setCorrectCount(0);
    answered.current = false;
    focusAfter.current = "choice";
    toTop.current = true;
  };

  useEffect(() => () => stopSpeaking(), []);

  const done = round ? step >= round.mine.length : false;
  const current = !round ? 0 : done ? lines.length : round.mine[step];
  const visible = !round ? [] : done ? lines : lines.slice(0, picked ? current + 1 : current);

  // Every line that joins the chat is heard once, in order: the partner's lines, and the learner's once answered.
  useEffect(() => {
    if (!round) return;
    const from = heard.current;
    heard.current = visible.length;
    if (!sound || visible.length <= from) return;
    const items = lines.slice(from, visible.length).map((l, k) => ({ text: l.de, speaker: speakerIndex(l.speaker), src: audio[from + k] ?? null, fx: fx(l) }));
    play(`roleplay:${dialogueId}:${from}`, items, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible.length, round]);

  // Keep the newest line visible above the sticky answer panel (or the bar once the panel is gone).
  const keepNewestVisible = useCallback(() => {
    const last = chatRef.current?.lastElementChild as HTMLElement | null;
    if (!last) return;
    const r = last.getBoundingClientRect();
    // The header hides on scroll on phones (its bottom edge is then above the screen).
    const headerBottom = Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom ?? 0);
    const chromeTops = [...document.querySelectorAll("[data-bottom-chrome]")]
      .filter((c) => getComputedStyle(c).display !== "none")
      .map((c) => c.getBoundingClientRect().top);
    const limit = Math.min(window.innerHeight, panelRef.current?.getBoundingClientRect().top ?? Infinity, ...chromeTops) - 8;
    let dy = 0;
    if (r.bottom > limit) dy = r.bottom - limit;
    // Never push the line's top under the header (very tall line on a tiny screen: show its start).
    if (r.top - dy < headerBottom + 8) dy = r.top - headerBottom - 8;
    if (dy > 0) window.scrollBy({ top: dy, behavior: "instant" });
  }, []);

  useLayoutEffect(() => {
    if (!round) return;
    if (toTop.current) {
      toTop.current = false;
      document.getElementById("rp-title")?.scrollIntoView({ block: "start", behavior: "instant" });
    }
    keepNewestVisible();
  }, [visible.length, round, built.length, keepNewestVisible]);

  // The bar and the panel grow (a long status, more placed tiles), which moves things a frame later.
  useEffect(() => {
    const barEl = document.querySelector("[data-action-button]")?.parentElement;
    if (!round || !barEl) return;
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(keepNewestVisible);
    });
    ro.observe(barEl);
    if (panelRef.current) ro.observe(panelRef.current);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [round, keepNewestVisible]);

  useEffect(() => {
    const what = focusAfter.current;
    focusAfter.current = null;
    if (what === "action") actionRef.current?.focus({ preventScroll: true });
    if (what === "choice") choicesRef.current?.querySelector<HTMLButtonElement>("button:not([aria-disabled=true])")?.focus({ preventScroll: true });
    if (what === "summary") summaryRef.current?.focus({ preventScroll: true });
  });

  if (!round) {
    return (
      <section aria-labelledby="rp-title" className="card space-y-4 p-5 sm:p-6">
        <h3 id="rp-title" className="text-xl font-extrabold">
          {t("title")}
        </h3>
        <p className="text-text-muted">{t("intro")}</p>
        <div className="space-y-2">
          <p id="rp-level" className="text-sm font-bold">
            {t("level")}
          </p>
          <div role="group" aria-labelledby="rp-level" className="grid gap-2 sm:grid-cols-2">
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                data-rp-level={l}
                aria-pressed={level === l}
                onClick={() => setLevel(l)}
                className="pill min-h-14 flex-col items-start justify-center gap-0 py-2 text-start"
              >
                <span className="font-extrabold">{t(`levels.${l}`)}</span>
                <span className="text-xs font-normal text-text-muted">{t(`levelHints.${l}`)}</span>
              </button>
            ))}
          </div>
        </div>
        <div role="group" aria-label={t("chooseRole")} className="grid gap-3 sm:grid-cols-2">
          {speakers.map((name) => (
            <button key={name} type="button" onClick={() => start(name)} className="pill min-h-16 justify-start gap-3 py-2 text-base text-text">
              <SpeakerAvatar index={speakerIndex(name)} name={name} />
              <span>{t("playAs", { name })}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  const line = done ? null : lines[current];
  const choices = done ? [] : round.choices[current];
  const words = line ? tileWords(line.de) : [];
  const order = done ? [] : round.tiles[current];
  const isBuild = round.level === "build";
  const wasRight = picked !== null && line !== null && (isBuild ? sameSentence(picked, line.de) : picked === line.de);
  const allPlaced = built.length === words.length;

  const answer = (given: string) => {
    if (answered.current || picked !== null || !line) return;
    answered.current = true;
    setPicked(given);
    if (isBuild ? sameSentence(given, line.de) : given === line.de) setCorrectCount((n) => n + 1);
    focusAfter.current = "action";
  };

  const place = (tile: number) => {
    if (picked !== null || built.includes(tile)) return;
    const next = [...built, tile];
    setBuilt(next);
    focusAfter.current = next.length === words.length ? "action" : "choice";
  };
  const unplace = (tile: number) => {
    if (picked !== null) return;
    setBuilt(built.filter((x) => x !== tile));
    focusAfter.current = "choice";
  };

  const next = () => {
    if (!answered.current) return;
    answered.current = false;
    const finished = step + 1 >= round.mine.length;
    if (finished) recordRolePlay(dialogueId);
    setStep(step + 1);
    setPicked(null);
    setBuilt([]);
    focusAfter.current = finished ? "summary" : "choice";
  };

  const otherRole = speakers.find((s) => s !== round.role) ?? round.role;

  const status = done
    ? t("summary", { correct: correctCount, total: round.mine.length })
    : picked === null
      ? isBuild
        ? t("buildTurn")
        : t("yourTurn")
      : wasRight
        ? `✓ ${t("correct")}`
        : `✗ ${t("wrong")} ${line!.de}`;

  const tileClass = "pill min-h-11 px-3 py-1.5 text-base text-text";

  return (
    <section aria-labelledby="rp-title" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 id="rp-title" className="scroll-mt-24 text-xl font-extrabold">
          {t("title")}: {t("playAs", { name: round.role })}
        </h3>
        <button
          type="button"
          data-rp-sound
          aria-pressed={sound}
          onClick={() => {
            if (sound) stopSpeaking();
            setSound(!sound);
          }}
          className="pill shrink-0 gap-1 text-sm"
        >
          <span aria-hidden="true">{sound ? "🔊" : "🔇"}</span> {t("sound")}
        </button>
      </div>

      <ol ref={chatRef} className="flex flex-col gap-3">
        {visible.map((l, i) => {
          const idx = speakerIndex(l.speaker);
          const mine = l.speaker === round.role;
          return (
            <li key={i} data-line className={"flex max-w-[92%] gap-3 " + (idx === 0 ? "self-start" : "flex-row-reverse self-end")}>
              <SpeakerAvatar index={idx} name={l.speaker} size={40} />
              <div
                className={
                  "space-y-1 rounded-3xl border px-4 py-3 shadow-soft " +
                  (mine ? "border-primary bg-primary-soft" : "border-border bg-surface")
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="eyebrow">{l.speaker}</p>
                  <SpeakButton text={l.de} plain clip={{ src: audio[i] ?? null, fx: fx(l) }} className="-my-2 -me-2" />
                </div>
                <p dir="ltr" lang="de" className="text-lg font-bold leading-relaxed">
                  {l.de}
                </p>
                <p lang={translationLocale} className="text-sm text-text-muted">
                  {l[translationLocale]}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {line && (
        <div
          ref={panelRef}
          data-choices-panel
          className="sticky bottom-[calc(var(--bottom-chrome-h)+0.5rem)] z-30 space-y-2 rounded-3xl border border-border bg-surface/95 p-3 shadow-lift backdrop-blur"
        >
          {/* What the learner's character wants to say, in the learner's language. */}
          <p data-rp-say className="text-sm">
            <span aria-hidden="true">🗣️ </span>
            <span className="font-bold text-text-muted">{t("say")}:</span> <span lang={translationLocale}>{line[translationLocale]}</span>
          </p>

          {isBuild ? (
            <>
              <div
                data-rp-built
                aria-label={t("yourSentence")}
                role="group"
                dir="ltr"
                lang="de"
                className={
                  "flex min-h-14 flex-wrap items-center gap-1.5 rounded-2xl border-2 border-dashed p-2 " +
                  (picked === null ? "border-border" : wasRight ? "border-success bg-success-soft" : "border-danger bg-danger-soft")
                }
              >
                {built.map((tile) => (
                  <button key={tile} type="button" aria-disabled={picked !== null} onClick={() => unplace(tile)} className={tileClass + " bg-primary-soft"}>
                    {words[tile]}
                  </button>
                ))}
              </div>
              <div ref={choicesRef} data-rp-tiles role="group" aria-label={t("tiles")} dir="ltr" lang="de" className="flex flex-wrap gap-1.5">
                {order.map((tile) => (
                  <button
                    key={tile}
                    type="button"
                    aria-disabled={picked !== null || built.includes(tile)}
                    onClick={() => place(tile)}
                    className={tileClass + " aria-disabled:invisible"}
                  >
                    {words[tile]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div ref={choicesRef} role="group" aria-label={t("pickReply")} className="grid gap-2">
              {choices.map((c) => {
                const isAnswer = picked !== null && c === line.de;
                const isWrongPick = picked !== null && c === picked && !wasRight;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-disabled={picked !== null}
                    onClick={() => answer(c)}
                    className={
                      "pill min-h-11 justify-start whitespace-normal py-1.5 text-start text-sm text-text aria-disabled:cursor-default sm:text-base " +
                      (isAnswer
                        ? "border-success bg-success-soft text-success"
                        : isWrongPick
                          ? "border-danger bg-danger-soft text-danger"
                          : picked !== null
                            ? "opacity-60"
                            : "")
                    }
                  >
                    <bdi dir="ltr" lang="de">
                      {c}
                    </bdi>
                    {isAnswer && <span aria-hidden="true"> ✓</span>}
                    {isWrongPick && <span aria-hidden="true"> ✗</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {done && (
        <div className="card-hero space-y-3 p-6 text-center">
          <Mascot mood={correctCount >= round.mine.length - 1 ? "celebrating" : "speaking"} size={100} className="mx-auto" />
          <h4 ref={summaryRef} tabIndex={-1} className="text-2xl font-extrabold outline-none">
            {t("done")}
          </h4>
          <p>{t("summary", { correct: correctCount, total: round.mine.length })}</p>
          {round.level === "choose" && (
            <button type="button" data-rp-try-build onClick={() => start(round.role, "build")} className="btn btn-secondary">
              {t("tryBuild")}
            </button>
          )}
        </div>
      )}

      <StickyActionBar
        ref={actionRef}
        label={
          done ? (
            t("again")
          ) : isBuild && picked === null ? (
            t("check")
          ) : (
            <>
              {t("next")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
            </>
          )
        }
        disabled={!done && picked === null && !(isBuild && allPlaced)}
        onAction={
          done
            ? () => start(round.role, round.level)
            : isBuild && picked === null
              ? () => answer(built.map((tile) => words[tile]).join(" "))
              : next
        }
        status={status}
        statusTone={done || picked === null ? "hint" : wasRight ? "success" : "danger"}
        secondary={
          <button type="button" disabled={!done} onClick={() => start(otherRole, round.level)} className="btn btn-secondary shrink-0">
            {t("otherRole")}
          </button>
        }
      />
    </section>
  );
}
