import { checkDictation, compareWord, dictationWords } from "./dictation";
import type { DictationOp } from "./dictation";
import { wordsForDigits } from "./speakCheck";
import type { VerbEntry } from "../types/verb";

/**
 * Übersetzen: the learner translates a Farsi line into German, typed or spoken. Checked offline: the answer is aligned
 * word by word with every accepted translation, the closest one wins, and each difference is sorted into a kind of
 * mistake (article, verb form, word order …) so the learner is told what to fix, not only that something is wrong.
 * Pure: no React, no browser APIs.
 */

export type InputMode = "typed" | "spoken";

/**
 * Minor slips (spelling, umlaut, capital letter) cost a little and do not fail a line. Everything else is a real
 * mistake: the line has to be done again.
 */
export type ProblemKind =
  | "capital"
  | "umlaut"
  | "spelling"
  | "order"
  | "article"
  | "verbForm"
  | "negation"
  | "pronoun"
  | "preposition"
  | "word"
  | "missing"
  | "extra";

export const MINOR_KINDS: ReadonlySet<ProblemKind> = new Set(["capital", "umlaut", "spelling"]);
export const isMinorKind = (k: ProblemKind): boolean => MINOR_KINDS.has(k);

export interface Problem {
  kind: ProblemKind;
  /** The word the model answer has (null for an extra word). */
  expected: string | null;
  /** What the learner wrote in its place (null when it is missing). */
  typed: string | null;
  /** For verbForm: the verb both forms belong to. */
  verbId?: string;
}

/** One word of the model answer as the learner sees it after checking. */
export type MarkedWord =
  | { type: "word"; expected: string; typed: string | null; kind: ProblemKind | null }
  | { type: "extra"; typed: string; kind: ProblemKind };

export interface LineResult {
  /** 1 to 10. */
  score: number;
  /** No real mistakes (minor slips allowed). */
  passed: boolean;
  /** The accepted translation closest to the answer. */
  closest: string;
  words: MarkedWord[];
  problems: Problem[];
  /** What was checked (for speech: the recogniser's best guess). */
  answer: string;
}

export interface PassageResult {
  score: number;
  passed: boolean;
  lines: LineResult[];
}

/* ---------- word families ---------- */

const set = (s: string): ReadonlySet<string> => new Set(s.split(" "));

/** Articles and the words that decline like them. A swap inside this group is a gender or case ending mistake. */
const DETERMINERS = set(
  "der die das den dem des ein eine einen einem einer eines " +
    "mein meine meinen meinem meiner meines dein deine deinen deinem deiner deines " +
    "sein seine seinen seinem seiner seines ihr ihre ihren ihrem ihrer ihres " +
    "unser unsere unseren unserem unserer unseres euer eure euren eurem eurer eures " +
    "dieser diese diesen diesem dieses welcher welche welchen welchem welches",
);
const NEGATION = set("nicht kein keine keinen keinem keiner keines");
const PRONOUNS = set("ich du er sie es wir ihr mich dich ihn uns euch mir dir ihm ihnen");
const PREPOSITIONS = set(
  "in im ins an am ans auf aus bei beim mit nach von vom zu zum zur seit für ohne durch gegen um bis über unter vor hinter neben zwischen",
);
/** Not counted as extra words when spoken. */
const FILLERS = set("äh ähm hm hmm ehm");

export type VerbForms = ReadonlyMap<string, ReadonlySet<string>>;

/** Every written form of every verb (lower case) → the verbs it belongs to. */
export function buildVerbForms(verbs: readonly VerbEntry[]): VerbForms {
  const map = new Map<string, Set<string>>();
  const add = (form: string, id: string) => {
    for (const w of form.toLowerCase().split(/\s+/u)) {
      if (!w) continue;
      let s = map.get(w);
      if (!s) map.set(w, (s = new Set()));
      s.add(id);
    }
  };
  for (const v of verbs) {
    add(v.infinitive, v.id);
    add(v.perfekt.partizip2, v.id);
    if (v.separable) add(v.separable.stem, v.id);
    for (const f of Object.values(v.present)) add(f, v.id);
    for (const f of Object.values(v.praeteritum ?? {})) add(f, v.id);
  }
  return map;
}

function sameVerb(forms: VerbForms, a: string, b: string): string | null {
  const x = forms.get(a.toLowerCase());
  const y = forms.get(b.toLowerCase());
  if (!x || !y) return null;
  for (const id of x) if (y.has(id)) return id;
  return null;
}

function classifySwap(forms: VerbForms, expected: string, typed: string): { kind: ProblemKind; verbId?: string } {
  const e = expected.toLowerCase();
  const t = typed.toLowerCase();
  if (NEGATION.has(e) && NEGATION.has(t) && (e === "nicht" || t === "nicht")) return { kind: "negation" };
  if (DETERMINERS.has(e) && DETERMINERS.has(t)) return { kind: "article" };
  if (NEGATION.has(e) && NEGATION.has(t)) return { kind: "article" }; // kein / keinen: the ending
  if (PRONOUNS.has(e) && PRONOUNS.has(t)) return { kind: "pronoun" };
  const verbId = sameVerb(forms, e, t);
  if (verbId) return { kind: "verbForm", verbId };
  if (PREPOSITIONS.has(e) && PREPOSITIONS.has(t)) return { kind: "preposition" };
  return { kind: "word" };
}

/* ---------- checking one line ---------- */

const WEIGHT_MINOR = 0.25;
const WEIGHT_ORDER = 0.75;

function minorKind(mark: "case" | "umlaut" | "typo", expected: string, first: boolean): ProblemKind | null {
  if (mark === "umlaut") return "umlaut";
  if (mark === "typo") return "spelling";
  // Only a noun (or Sie) written small, or a word written big, is worth a remark; the first word of a sentence is not.
  return first ? null : "capital";
}

interface Graded {
  words: MarkedWord[];
  problems: Problem[];
  penalty: number;
  total: number;
}

function grade(ops: DictationOp[], forms: VerbForms, mode: InputMode): Graded {
  const words: MarkedWord[] = [];
  const problems: Problem[] = [];
  let penalty = 0;
  let total = 0;

  /*
   * A word the model has in one place and the learner wrote in another was only put in the wrong place. The alignment
   * shows that as a missing + an extra word, or (when two words swap) as two wrong words, so the expected words of
   * wrong/missing ops are matched with the typed words of wrong/extra ops elsewhere.
   */
  const moved = new Set<number>(); // ops whose expected word was written elsewhere
  const consumed = new Set<number>(); // ops whose typed word belongs elsewhere
  for (let i = 0; i < ops.length; i++) {
    const a = ops[i];
    if (a.type !== "word" || (a.mark !== "missing" && a.mark !== "wrong")) continue;
    for (let j = 0; j < ops.length; j++) {
      const b = ops[j];
      if (j === i || consumed.has(j)) continue;
      const typed = b.type === "extra" ? b.typed : b.mark === "wrong" ? b.typed : null;
      if (typed === null) continue;
      const m = compareWord(a.expected, typed);
      if (m === "ok" || m === "case") {
        moved.add(i);
        consumed.add(j);
        break;
      }
    }
  }

  const extra = (typed: string) => {
    if (mode === "spoken" && FILLERS.has(typed.toLowerCase())) return false;
    problems.push({ kind: "extra", expected: null, typed });
    penalty += 1;
    return true;
  };

  let first = true;
  ops.forEach((op, i) => {
    if (op.type === "extra") {
      if (consumed.has(i)) words.push({ type: "extra", typed: op.typed, kind: "order" });
      else if (extra(op.typed)) words.push({ type: "extra", typed: op.typed, kind: "extra" });
      return;
    }
    total++;
    const isFirst = first;
    first = false;
    if (moved.has(i)) {
      words.push({ type: "word", expected: op.expected, typed: null, kind: "order" });
      problems.push({ kind: "order", expected: op.expected, typed: null });
      penalty += WEIGHT_ORDER;
      if (op.typed !== null && !consumed.has(i) && extra(op.typed)) words.push({ type: "extra", typed: op.typed, kind: "extra" });
      return;
    }
    if (op.mark === "wrong" && consumed.has(i)) {
      // Its typed word was moved here from elsewhere; the expected word itself is missing.
      words.push({ type: "word", expected: op.expected, typed: null, kind: "missing" });
      problems.push({ kind: "missing", expected: op.expected, typed: null });
      penalty += 1;
      return;
    }
    switch (op.mark) {
      case "ok":
        words.push({ type: "word", expected: op.expected, typed: null, kind: null });
        return;
      case "umlaut":
      case "typo": {
        // One letter is often the whole grammar: wohne / wohnt, einen / einem, fahrt / fährt.
        const swap = classifySwap(forms, op.expected, op.typed ?? "");
        if (swap.kind !== "word") {
          words.push({ type: "word", expected: op.expected, typed: op.typed, kind: swap.kind });
          problems.push({ kind: swap.kind, expected: op.expected, typed: op.typed, ...(swap.verbId ? { verbId: swap.verbId } : {}) });
          penalty += 1;
          return;
        }
      }
      // falls through
      case "case": {
        // Speech recognition decides capitals and spelling itself: nothing to blame the learner for.
        const kind = mode === "spoken" && op.mark === "case" ? null : minorKind(op.mark, op.expected, isFirst);
        words.push({ type: "word", expected: op.expected, typed: kind ? op.typed : null, kind });
        if (kind) {
          problems.push({ kind, expected: op.expected, typed: op.typed });
          penalty += WEIGHT_MINOR;
        }
        return;
      }
      case "missing":
        words.push({ type: "word", expected: op.expected, typed: null, kind: "missing" });
        problems.push({ kind: "missing", expected: op.expected, typed: null });
        penalty += 1;
        return;
      case "wrong": {
        const typed = op.typed ?? "";
        const { kind, verbId } = classifySwap(forms, op.expected, typed);
        words.push({ type: "word", expected: op.expected, typed, kind });
        problems.push({ kind, expected: op.expected, typed, ...(verbId ? { verbId } : {}) });
        penalty += 1;
      }
    }
  });

  // An order mistake is one mistake, not one per moved word.
  const orderCount = problems.filter((p) => p.kind === "order").length;
  if (orderCount > 1) penalty -= (orderCount - 1) * WEIGHT_ORDER * 0.5;
  return { words, problems, penalty, total };
}

/** 1 to 10 from the penalty points and the length of the sentence. */
export function scoreOf(penalty: number, total: number, passed: boolean): number {
  if (penalty <= 0) return 10;
  const raw = Math.round(10 - (12 * penalty) / Math.max(total, 1));
  return Math.max(1, Math.min(passed ? 9 : 8, raw));
}

/**
 * Checks one answer against the accepted translations of a line. `answers` are the learner's candidates: one when
 * typed, the recogniser's alternatives when spoken (the best one is used).
 */
export function checkLine(accepted: readonly string[], answers: readonly string[], forms: VerbForms, mode: InputMode = "typed"): LineResult {
  let best: (Graded & { closest: string; answer: string }) | null = null;
  for (const raw of answers.length > 0 ? answers : [""]) {
    const answer = (mode === "spoken" ? wordsForDigits(raw) : raw).normalize("NFC").trim();
    for (const model of accepted) {
      const g = grade(checkDictation(model, answer).ops, forms, mode);
      if (!best || g.penalty < best.penalty - 1e-9) best = { ...g, closest: model, answer };
    }
  }
  const b = best!;
  const passed = b.problems.every((p) => isMinorKind(p.kind));
  return { score: scoreOf(b.penalty, b.total, passed), passed, closest: b.closest, words: b.words, problems: b.problems, answer: b.answer };
}

export function passageResult(lines: LineResult[]): PassageResult {
  const passed = lines.every((l) => l.passed);
  const mean = lines.length === 0 ? 1 : Math.round(lines.reduce((n, l) => n + l.score, 0) / lines.length);
  // A passage with a real mistake never looks as good as one with only slips.
  return { score: passed ? mean : Math.min(8, mean), passed, lines };
}

/* ---------- a lesson round ---------- */

/**
 * Words the learner got wrong (lower case), to find a reserve passage that practises them again. Verb mistakes add
 * every form of the verb, so a passage with another form of it also counts.
 */
export function weakWords(problems: readonly Problem[], forms: VerbForms): Set<string> {
  const out = new Set<string>();
  for (const p of problems) {
    if (isMinorKind(p.kind) || p.kind === "extra" || !p.expected) continue;
    const w = p.expected.toLowerCase();
    if (DETERMINERS.has(w) || PRONOUNS.has(w) || (PREPOSITIONS.has(w) && p.kind !== "preposition")) continue;
    out.add(w);
    if (p.verbId) for (const [form, ids] of forms) if (ids.has(p.verbId)) out.add(form);
  }
  return out;
}

export interface QueuePassage {
  id: string;
  reserve: boolean;
  lines: { de: string[] }[];
}

/** How many other passages come before a failed one is tried again. */
export const RETRY_GAP = 2;

/**
 * The reserve passage (not used yet) that shares the most words with the learner's mistakes, or null when none
 * shares any.
 */
export function pickReserve<T extends QueuePassage>(passages: readonly T[], used: ReadonlySet<string>, weak: ReadonlySet<string>): T | null {
  let best: T | null = null;
  let bestHits = 0;
  for (const p of passages) {
    if (!p.reserve || used.has(p.id)) continue;
    const words = new Set(p.lines.flatMap((l) => l.de.flatMap((d) => dictationWords(d).map((w) => w.toLowerCase()))));
    let hits = 0;
    for (const w of weak) if (words.has(w)) hits++;
    if (hits > bestHits) {
      best = p;
      bestHits = hits;
    }
  }
  return best;
}

/**
 * The queue after a passage has been checked: a passed passage leaves it; a failed one comes back after RETRY_GAP
 * others, and a reserve passage on the same words is put right after the current one. `queue[0]` is the passage just
 * checked.
 */
export function nextQueue(queue: readonly string[], passed: boolean, reserve: string | null): string[] {
  const [current, ...rest] = queue;
  if (current === undefined) return [];
  if (passed) return rest;
  const out = [...rest];
  if (reserve && !out.includes(reserve)) out.unshift(reserve);
  out.splice(Math.min(RETRY_GAP, out.length), 0, current);
  return out;
}
