import { PERSONS } from "../types/verb";
import type { Conjugation, Person, VerbEntry } from "../types/verb";

export type DrillMode = "present" | "perfekt" | "mixed";
export type DrillKind = "present" | "perfekt" | "sentence" | "perfektSentence";
export type CheckResult = "correct" | "umlaut" | "wrong";

export interface DrillQuestion {
  verb: VerbEntry;
  person: Person;
  kind: DrillKind;
}

export const PRONOUN: Record<Person, string> = {
  ich: "ich",
  du: "du",
  er_sie_es: "er/sie/es",
  wir: "wir",
  ihr: "ihr",
  sie_Sie: "sie/Sie",
};

export const WRONG_WEIGHT = 4;

/** Questions in one practice round; the round ends with a summary. */
export const SESSION_LENGTH = 15;

/** NFC-normalise, trim, collapse spaces, lower-case. Umlauts and ß are kept (strict). */
export function normalizeAnswer(s: string): string {
  return s.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
}

export function stripUmlauts(s: string): string {
  return s.replace(/ä/gu, "a").replace(/ö/gu, "o").replace(/ü/gu, "u").replace(/ß/gu, "ss");
}

/**
 * Case-insensitive, but umlauts and ß are compared strictly.
 * Returns "umlaut" when the answer is only wrong because of umlauts/ß (so the UI can hint).
 */
export function checkAnswer(input: string, accepted: string | readonly string[]): CheckResult {
  const list = typeof accepted === "string" ? [accepted] : accepted;
  const a = normalizeAnswer(input);
  if (list.some((e) => normalizeAnswer(e) === a)) return "correct";
  if (a.length > 0) {
    const s = stripUmlauts(a);
    if (list.some((e) => stripUmlauts(normalizeAnswer(e)) === s)) return "umlaut";
  }
  return "wrong";
}

/** Accepted answers for a present-tense question. Separable verbs accept the stem form with or without the prefix. */
export function presentAnswers(verb: VerbEntry, person: Person): { display: string; accepted: string[] } {
  const form = verb.present[person];
  if (verb.separable) {
    const full = `${form} ${verb.separable.prefix}`;
    return { display: full, accepted: [full, form] };
  }
  return { display: form, accepted: [form] };
}

export interface PerfektCheck {
  auxCorrect: boolean;
  participle: CheckResult;
  correct: boolean;
}

export function checkPerfekt(
  auxChoice: "haben" | "sein" | null,
  input: string,
  verb: VerbEntry,
): PerfektCheck {
  const auxCorrect = auxChoice === verb.perfekt.auxiliary;
  const participle = checkAnswer(input, verb.perfekt.partizip2);
  return { auxCorrect, participle, correct: auxCorrect && participle === "correct" };
}

function weightedIndex(weights: readonly number[], rng: () => number): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/**
 * Weighted-random question. Verbs answered wrongly are WRONG_WEIGHT times likelier; never the same verb twice in a row.
 * `sentences` (pack practice, review): the fill-in-the-blank sentences join, for verbs that have one — "present" mode
 * then asks a form or the example with its verb left out, "perfekt" mode the auxiliary + participle or the Perfekt
 * sentence with both left out, "mixed" any of the four; each equally likely.
 */
export function pickQuestion(
  pool: readonly VerbEntry[],
  mode: DrillMode,
  wrongVerbIds: readonly string[],
  lastVerbId: string | null,
  rng: () => number = Math.random,
  { sentences = false }: { sentences?: boolean } = {},
): DrillQuestion {
  if (pool.length === 0) throw new Error("pickQuestion: empty pool");
  const candidates = pool.length > 1 ? pool.filter((v) => v.id !== lastVerbId) : pool;
  const weights = candidates.map((v) => (wrongVerbIds.includes(v.id) ? WRONG_WEIGHT : 1));
  const verb = candidates[weightedIndex(weights, rng)];
  const person = PERSONS[Math.min(PERSONS.length - 1, Math.floor(rng() * PERSONS.length))];
  if (sentences) {
    const kinds: DrillKind[] = [];
    if (mode !== "perfekt") kinds.push("present", ...(sentenceBlank(verb) ? (["sentence"] as const) : []));
    if (mode !== "present") kinds.push("perfekt", ...(perfektBlanks(verb) ? (["perfektSentence"] as const) : []));
    if (kinds.length > (mode === "mixed" ? 2 : 1)) {
      return { verb, person, kind: kinds[Math.min(kinds.length - 1, Math.floor(rng() * kinds.length))] };
    }
  }
  const kind: DrillKind = mode === "mixed" ? (rng() < 0.5 ? "present" : "perfekt") : mode;
  return { verb, person, kind };
}

/** Right answers in a row that take a verb off the review list (a wrong answer starts the count again). */
export const REVIEW_CLEAR = 3;

/** Questions in a review round: three per verb to review, at least 5, at most SESSION_LENGTH. */
export function reviewRoundLength(verbCount: number): number {
  return Math.min(SESSION_LENGTH, Math.max(5, verbCount * REVIEW_CLEAR));
}

export interface DrillStats {
  score: number;
  streak: number;
  bestStreak: number;
  /** The review list: verbs answered wrongly, until they are answered right REVIEW_CLEAR times in a row. */
  wrongVerbIds: string[];
  /** Right answers in a row so far, for verbs on the review list. */
  reviewHits: Record<string, number>;
}

export function applyResult(stats: DrillStats, verbId: string, correct: boolean): DrillStats {
  const streak = correct ? stats.streak + 1 : 0;
  const onList = stats.wrongVerbIds.includes(verbId);
  const { [verbId]: hits = 0, ...otherHits } = stats.reviewHits;
  let wrongVerbIds = stats.wrongVerbIds;
  let reviewHits = stats.reviewHits;
  if (!correct) {
    wrongVerbIds = onList ? wrongVerbIds : [...wrongVerbIds, verbId];
    reviewHits = { ...otherHits, [verbId]: 0 };
  } else if (onList) {
    const next = hits + 1;
    if (next >= REVIEW_CLEAR) {
      wrongVerbIds = wrongVerbIds.filter((id) => id !== verbId);
      reviewHits = otherHits;
    } else reviewHits = { ...otherHits, [verbId]: next };
  }
  return {
    score: correct ? stats.score + 1 : stats.score,
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
    wrongVerbIds,
    reviewHits,
  };
}

export interface TableCell {
  result: CheckResult;
  /** The form to show (separable verbs with the prefix). */
  expected: string;
}

/** "Fill the table" in the Perfekt: each cell is the auxiliary and the participle ("habe gemacht"), checked on its own. */
export function checkPerfektTable(forms: Readonly<Conjugation>, inputs: Readonly<Record<Person, string>>): Record<Person, TableCell> {
  return Object.fromEntries(
    PERSONS.map((p) => [p, { result: checkAnswer(inputs[p] ?? "", forms[p]), expected: forms[p] }]),
  ) as Record<Person, TableCell>;
}

/** "Fill the table": each of the six present-tense forms checked on its own, like a single drill answer. */
export function checkPresentTable(verb: VerbEntry, inputs: Readonly<Record<Person, string>>): Record<Person, TableCell> {
  return Object.fromEntries(
    PERSONS.map((p) => {
      const { display, accepted } = presentAnswers(verb, p);
      return [p, { result: checkAnswer(inputs[p] ?? "", accepted), expected: display }];
    }),
  ) as Record<Person, TableCell>;
}

export interface SentenceBlank {
  /** The sentence around the gap. */
  before: string;
  after: string;
  /** The left-out word, as written in the sentence. */
  answer: string;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
/** `word` as a whole word (not inside another one), case-insensitive. */
const wholeWord = (word: string, flags = "iu") => new RegExp(`(?<!\\p{L})${escapeRegExp(word)}(?!\\p{L})`, flags);

/** The verb's example sentence with its finite verb left out (see VerbEntry.example.blank), or null without one. */
export function sentenceBlank(verb: VerbEntry): SentenceBlank | null {
  const { de, blank } = verb.example;
  if (!blank) return null;
  const m = wholeWord(blank).exec(de);
  if (!m) return null;
  return { before: de.slice(0, m.index), after: de.slice(m.index + m[0].length), answer: m[0] };
}

/**
 * Why the example's blank is not a fair question, or null if it is: it must occur exactly once in the sentence as a
 * whole word and be the finite part of one of the present-tense forms; a separable verb's prefix must follow it, so
 * the sentence still shows which verb it is.
 */
export function checkSentenceBlank(verb: VerbEntry): string | null {
  const { de, blank } = verb.example;
  if (blank === undefined) return null;
  const count = de.match(wholeWord(blank, "giu"))?.length ?? 0;
  if (count !== 1) return `"${blank}" occurs ${count} times in the sentence, not once`;
  const finite = Object.values(verb.present).map((f) => normalizeAnswer(f.split(" ")[0]));
  if (!finite.includes(normalizeAnswer(blank))) return `"${blank}" is not a present-tense form of "${verb.infinitive}"`;
  if (verb.separable && !wholeWord(verb.separable.prefix).test(sentenceBlank(verb)!.after)) {
    return `the prefix "${verb.separable.prefix}" does not follow "${blank}"`;
  }
  return null;
}

/** The present-tense forms of the two auxiliaries, the words a Perfekt sentence's first gap can hold. */
export const AUX_FORMS: Readonly<Record<"haben" | "sein", readonly string[]>> = {
  haben: ["habe", "hast", "hat", "haben", "habt"],
  sein: ["bin", "bist", "ist", "sind", "seid"],
};

export interface PerfektBlanks {
  /** The sentence around the two gaps: before the auxiliary, between it and the participle, after the participle. */
  before: string;
  between: string;
  after: string;
  /** The left-out words, as written in the sentence. */
  aux: string;
  participle: string;
}

/**
 * The verb's Perfekt sentence with the auxiliary and the participle left out ("Gestern ___ ich nach Berlin ___."), or
 * null without one. The auxiliary is the sentence's only form of haben or sein (checkPerfektBlanks).
 */
export function perfektBlanks(verb: VerbEntry): PerfektBlanks | null {
  const de = verb.perfektExample?.de;
  if (!de) return null;
  const aux = [...AUX_FORMS.haben, ...AUX_FORMS.sein].map((f) => wholeWord(f).exec(de)).find((m) => m !== null);
  const part = wholeWord(verb.perfekt.partizip2).exec(de);
  if (!aux || !part || aux.index > part.index) return null;
  return {
    before: de.slice(0, aux.index),
    between: de.slice(aux.index + aux[0].length, part.index),
    after: de.slice(part.index + part[0].length),
    aux: aux[0],
    participle: part[0],
  };
}

/** Why the Perfekt sentence is not a fair question, or null if it is: one auxiliary (the verb's), then the participle once. */
export function checkPerfektBlanks(verb: VerbEntry): string | null {
  const de = verb.perfektExample?.de;
  if (de === undefined) return null;
  const count = (w: string) => de.match(wholeWord(w, "giu"))?.length ?? 0;
  const own = AUX_FORMS[verb.perfekt.auxiliary].reduce((n, f) => n + count(f), 0);
  const other = AUX_FORMS[verb.perfekt.auxiliary === "haben" ? "sein" : "haben"].reduce((n, f) => n + count(f), 0);
  if (own !== 1 || other !== 0) return `needs exactly one form of "${verb.perfekt.auxiliary}" (and none of the other auxiliary)`;
  if (count(verb.perfekt.partizip2) !== 1) return `"${verb.perfekt.partizip2}" must occur exactly once`;
  if (!perfektBlanks(verb)) return `the auxiliary must come before "${verb.perfekt.partizip2}"`;
  return null;
}

export interface PerfektSentenceCheck {
  auxCorrect: boolean;
  participle: CheckResult;
  correct: boolean;
}

/** Both gaps typed in one field, auxiliary first: "habe gegessen". */
export function checkPerfektSentence(input: string, blanks: PerfektBlanks): PerfektSentenceCheck {
  const [aux = "", ...rest] = normalizeAnswer(input).split(" ");
  const auxCorrect = aux === normalizeAnswer(blanks.aux);
  const participle = checkAnswer(rest.join(" "), blanks.participle);
  return { auxCorrect, participle, correct: auxCorrect && participle === "correct" };
}
