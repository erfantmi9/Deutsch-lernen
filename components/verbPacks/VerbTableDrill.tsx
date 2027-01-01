"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getPack, isPerfektPack, packVerbs } from "@/lib/verbPacks";
import { checkPerfektTable, checkPresentTable, PRONOUN, SESSION_LENGTH } from "@/lib/verbDrill";
import { perfektForms } from "@/lib/verbs";
import type { TableCell } from "@/lib/verbDrill";
import { recordActivity } from "@/stores/activityStore";
import { useVerbStore } from "@/stores/verbStore";
import { PERSONS } from "@/types/verb";
import type { Person, VerbEntry } from "@/types/verb";
import Mascot from "../illustrations/Mascot";
import SpecialCharBar from "../SpecialCharBar";
import FeedbackRegion from "../ui/FeedbackRegion";
import StickyActionBar from "../ui/StickyActionBar";
import { useScrollIntoViewOnChange } from "../ui/useScrollIntoViewOnChange";

const EMPTY: Record<Person, string> = { ich: "", du: "", er_sie_es: "", wir: "", ihr: "", sie_Sie: "" };

/**
 * /verbs/packs/[id]/table: step 1 of a pack, before the 15-question practice. One verb at a time, the learner writes all
 * six present-tense forms, then ONE Check marks every cell on its own (checkPresentTable: umlauts strict, a separable
 * prefix optional) and shows the right form under each wrong one. Focus mode like VerbDrill: close + progress, the
 * prompt, the six fields, then one in-flow row with ä ö ü ß and the button, the reserved feedback. Nothing is fixed to
 * the screen edge. The pack's verbs come in pack order, so the model verb (whose table the pack page shows) is first.
 * A Perfekt pack asks the Perfekt instead: each cell is the auxiliary and the participle ("habe gemacht").
 */
export default function VerbTableDrill({ packId }: { packId: string }) {
  const t = useTranslations("Verbs");
  const locale = useLocale() as "en" | "fa" | "de";
  const pack = getPack(packId)!;
  const list = packVerbs(pack);
  const packTitle = t(`packs.items.${pack.id}.title`);
  const packHref = `/verbs/packs/${pack.id}`;
  const perfekt = isPerfektPack(pack);

  const [index, setIndex] = useState(0);
  const [inputs, setInputs] = useState<Record<Person, string>>(EMPTY);
  const [cells, setCells] = useState<Record<Person, TableCell> | null>(null);
  const [right, setRight] = useState(0);
  const [missed, setMissed] = useState<VerbEntry[]>([]);
  const [finished, setFinished] = useState(false);

  const fieldRefs = useRef<Partial<Record<Person, HTMLInputElement | null>>>({});
  // The field ä ö ü ß go into: the last one focused (the buttons keep focus in it, see SpecialCharBar).
  const lastField = useRef<Person>("ich");
  const actionRef = useRef<HTMLButtonElement>(null);
  const summaryHeadingRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useScrollIntoViewOnChange<HTMLDivElement>(cells, { enabled: cells !== null, focus: false, block: "nearest" });

  // Loaded before the first write, or the saved verb progress would be replaced.
  const completeTable = useVerbStore((s) => s.completeTable);
  useEffect(() => {
    void useVerbStore.persist.rehydrate();
  }, []);

  const verb = list[index];
  const isLast = index === list.length - 1;

  // Focus: the first field for every verb, the button once checked, the summary heading at the end.
  useEffect(() => {
    if (finished) summaryHeadingRef.current?.focus();
    else if (cells) actionRef.current?.focus({ preventScroll: true });
    else fieldRefs.current.ich?.focus();
  }, [index, cells, finished]);

  const empty = PERSONS.filter((p) => inputs[p].trim() === "").length;

  const check = () => {
    if (cells || empty > 0) return;
    const res = perfekt ? checkPerfektTable(perfektForms(verb), inputs) : checkPresentTable(verb, inputs);
    const n = PERSONS.filter((p) => res[p].result === "correct").length;
    setCells(res);
    setRight((r) => r + n);
    if (n < PERSONS.length) setMissed((m) => [...m, verb]);
    recordActivity();
  };

  const next = () => {
    if (isLast) {
      completeTable(pack.id);
      setFinished(true);
      return;
    }
    setIndex((i) => i + 1);
    setInputs(EMPTY);
    setCells(null);
    lastField.current = "ich";
  };

  const restart = () => {
    setIndex(0);
    setInputs(EMPTY);
    setCells(null);
    setRight(0);
    setMissed([]);
    setFinished(false);
    lastField.current = "ich";
  };

  const insertChar = (ch: string) => {
    const p = lastField.current;
    const el = fieldRefs.current[p];
    const value = inputs[p];
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? start;
    setInputs((v) => ({ ...v, [p]: value.slice(0, start) + ch + value.slice(end) }));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + 1, start + 1);
    });
  };

  // Enter goes to the next empty field (after this one, else from the top); once all are filled it checks.
  const onFieldKey = (e: KeyboardEvent<HTMLInputElement>, i: number) => {
    if (e.key !== "Enter" || cells) return;
    e.preventDefault();
    const isEmpty = (p: Person) => inputs[p].trim() === "";
    const target = PERSONS.slice(i + 1).find(isEmpty) ?? PERSONS.slice(0, i + 1).find(isEmpty);
    if (target) fieldRefs.current[target]?.focus();
    else check();
  };

  // Enter is handled per field (onFieldKey); the form only stops a stray native submit.
  const onSubmit = (e: FormEvent) => e.preventDefault();

  const translation = verb.translations[locale === "de" ? "en" : locale];
  const done = finished ? list.length : index + (cells ? 1 : 0);
  const verbRight = cells ? PERSONS.filter((p) => cells[p].result === "correct").length : 0;
  const anyUmlaut = cells ? PERSONS.some((p) => cells[p].result === "umlaut") : false;
  const de = (chunks: ReactNode) => (
    <bdi dir="ltr" lang="de" className="font-extrabold">
      {chunks}
    </bdi>
  );

  return (
    <div className="mx-auto w-full max-w-xl space-y-3">
      {/* Close + progress over the pack's verbs. */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-3">
          <Link
            href={packHref}
            aria-label={t("packs.table.close")}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-xl text-text-muted shadow-soft hover:text-text"
          >
            <span aria-hidden="true">✕</span>
          </Link>
          <h1 id="table-title" className="min-w-0 flex-1 truncate text-lg font-extrabold">
            {t("packs.table.title")}
            <span className="font-bold text-text-muted"> · {packTitle}</span>
          </h1>
          {!finished && (
            <p className="shrink-0 text-sm">
              <span className="sr-only">{t("packs.table.verbCounter")} </span>
              <span dir="ltr" data-table-counter className="font-extrabold tabular-nums">
                {`${index + 1} / ${list.length}`}
              </span>
            </p>
          )}
        </div>
        <div
          role="progressbar"
          aria-labelledby="table-title"
          aria-valuemin={0}
          aria-valuemax={list.length}
          aria-valuenow={done}
          className="h-2 overflow-hidden rounded-full bg-surface-2"
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${(done / list.length) * 100}%` }} />
        </div>
      </div>

      {finished && (
        <div data-table-summary className="space-y-4">
          <div className="card-hero space-y-4 p-6 text-center">
            <Mascot mood={missed.length === 0 ? "celebrating" : "studying"} size={110} className="mx-auto" />
            <h2 ref={summaryHeadingRef} tabIndex={-1} className="text-2xl font-extrabold outline-none">
              {t("packs.table.summaryTitle")}
            </h2>
            <p className="text-lg">{t("packs.table.summaryScore", { correct: right, total: list.length * PERSONS.length })}</p>
          </div>

          {missed.length > 0 ? (
            <section aria-labelledby="table-missed" className="card space-y-2 p-4">
              <h3 id="table-missed" className="font-extrabold">
                {t("missedTitle")}
              </h3>
              <ul className="divide-y divide-border">
                {missed.map((v) => (
                  <li key={v.id}>
                    <Link href={`/verbs/${v.id}`} className="flex items-baseline justify-between gap-3 py-2 hover:text-primary">
                      <bdi dir="ltr" lang="de" className="font-bold">
                        {v.infinitive}
                      </bdi>
                      <span className="truncate text-sm text-text-muted">{v.translations[locale === "de" ? "en" : locale]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="feedback-success text-center font-bold">✓ {t("noMisses")}</p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Link
              href={{ pathname: "/verbs/practice", query: { pack: pack.id } }}
              data-table-to-practice
              className="btn btn-primary sm:col-span-2"
            >
              {t("packs.table.toPractice", { total: SESSION_LENGTH })}{" "}
              <span aria-hidden="true" className="rtl:-scale-x-100">
                →
              </span>
            </Link>
            <Link href={packHref} className="btn btn-secondary">
              {t("packs.backToPack")}
            </Link>
            <button type="button" data-table-again onClick={restart} className="btn btn-secondary">
              {t("packs.table.again")}
            </button>
          </div>
        </div>
      )}

      <section aria-labelledby="table-title" hidden={finished} className="space-y-3">
        <form onSubmit={onSubmit} className="space-y-3" noValidate>
          {/* Prompt */}
          <div className="card-hero px-4 py-3 text-center">
            <p className="eyebrow mb-1">{perfekt ? t("tabs.perfekt") : t("tabs.praesens")}</p>
            <p dir="ltr" lang="de" data-table-verb className="text-3xl font-extrabold">
              {verb.infinitive}
            </p>
            <p className="mt-1 text-sm text-text-muted">{translation}</p>
            <p className="mt-2 text-sm">{t.rich(perfekt ? "packs.table.introPerfekt" : "packs.table.intro", { verb: verb.infinitive, de })}</p>
            {verb.separable && !perfekt && (
              <p className="mt-2 rounded-2xl bg-role-verb px-3 py-2 text-xs">{t("separableDrillHint", { prefix: verb.separable.prefix })}</p>
            )}
          </div>

          {/* The six fields: German, so left to right in every locale (pronoun, then the form). */}
          <div dir="ltr" lang="de" className="space-y-2" data-table-cells>
            {PERSONS.map((p, i) => {
              const cell = cells?.[p];
              const id = `table-${p}`;
              const tone = !cell
                ? "border-border focus-visible:border-primary"
                : cell.result === "correct"
                  ? "border-success"
                  : cell.result === "umlaut"
                    ? "border-warning"
                    : "border-danger";
              return (
                <div key={p} data-cell={p} data-result={cell?.result} className="grid grid-cols-[5.5rem_1fr_1.5rem] items-center gap-x-2">
                  <label htmlFor={id} className="font-extrabold text-primary">
                    {PRONOUN[p]}
                  </label>
                  <input
                    id={id}
                    ref={(el) => {
                      fieldRefs.current[p] = el;
                    }}
                    value={inputs[p]}
                    onChange={(e) => setInputs((v) => ({ ...v, [p]: e.target.value }))}
                    onFocus={() => {
                      lastField.current = p;
                    }}
                    onKeyDown={(e) => onFieldKey(e, i)}
                    readOnly={cells !== null}
                    aria-invalid={cell ? cell.result !== "correct" : undefined}
                    aria-describedby={cell && cell.result !== "correct" ? `${id}-expected` : undefined}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint={i === PERSONS.length - 1 ? "done" : "next"}
                    className={
                      "h-11 w-full min-w-0 rounded-full border-2 bg-surface px-4 text-lg text-text shadow-soft outline-none focus-visible:ring-4 focus-visible:ring-primary/30 " +
                      tone
                    }
                  />
                  <span aria-hidden="true" className={
                      "text-center text-lg font-extrabold " +
                      (cell?.result === "correct" ? "text-success" : cell?.result === "umlaut" ? "text-warning" : "text-danger")
                    }
                  >
                    {cell ? (cell.result === "correct" ? "✓" : "✗") : ""}
                  </span>
                  {cell && cell.result !== "correct" && (
                    <p id={`${id}-expected`} data-expected className="col-start-2 px-4 pt-0.5 text-sm">
                      <span aria-hidden="true">→ </span>
                      <span className="font-extrabold">{cell.expected}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </form>

        <StickyActionBar
          inline
          ref={actionRef}
          label={
            cells ? (
              <>
                {isLast ? t("finish") : t("packs.table.nextVerb")} <span aria-hidden="true" className="rtl:-scale-x-100">→</span>
              </>
            ) : (
              t("check")
            )
          }
          disabled={!cells && empty > 0}
          onAction={() => (cells ? next() : check())}
          status={cells ? null : empty > 0 ? t("packs.table.cellsMissing", { count: empty }) : null}
          toolbar={<SpecialCharBar compact disabled={cells !== null} onInsert={insertChar} />}
        />

        <FeedbackRegion ref={feedbackRef} size="sm">
          {cells && (
            <div className={"space-y-1 " + (verbRight === PERSONS.length ? "feedback-success" : "feedback-error")}>
              <p className="font-bold">
                {verbRight === PERSONS.length ? `✓ ${t("correct")} ` : "✗ "}
                {t("packs.table.cellsRight", { correct: verbRight, total: PERSONS.length })}
              </p>
              {anyUmlaut && <p className="feedback-hint">⚠ {t("umlautHint")}</p>}
            </div>
          )}
        </FeedbackRegion>
      </section>
    </div>
  );
}
