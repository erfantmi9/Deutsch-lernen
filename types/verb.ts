import type { I18n2, I18n3, Level } from "./common";

export type VerbType = "regular" | "irregular" | "modal" | "separable" | "reflexive";
export type VerbCategory = "basic" | "daily" | "movement" | "communication" | "modal";

export const VERB_CATEGORIES: readonly VerbCategory[] = [
  "basic",
  "daily",
  "movement",
  "communication",
  "modal",
];

/**
 * How much a learner needs the verb, independent of its topic. essential: the ~40 verbs almost every A1 sentence
 * uses; common: frequent in everyday talk and in the A1 exam; useful: good to know, learn them last.
 */
export type VerbUsage = "essential" | "common" | "useful";
export const VERB_USAGES: readonly VerbUsage[] = ["essential", "common", "useful"];

export const PERSONS = ["ich", "du", "er_sie_es", "wir", "ihr", "sie_Sie"] as const;
export type Person = (typeof PERSONS)[number];

export type Conjugation = Record<Person, string>;

export interface VerbEntry {
  id: string;
  infinitive: string;
  level: Level;
  category: VerbCategory;
  usage: VerbUsage;
  translations: I18n2;
  type: VerbType;
  /** e.g. "a→ä" */
  stemChange?: string;
  /** Present for separable verbs. `present` stores the finite stem form WITHOUT the prefix. */
  separable?: { prefix: string; stem: string };
  /** FULL forms, stored explicitly, never computed at runtime. */
  present: Conjugation;
  perfekt: { auxiliary: "haben" | "sein"; partizip2: string };
  praeteritum?: Conjugation;
  /**
   * `blank`: the finite present-tense word of `de` that the fill-in-the-blank question leaves out (for separable verbs
   * only the stem part, the prefix stays in the sentence; for reflexive verbs the pronoun stays). Absent when the
   * sentence has no such word (e.g. it is in the Perfekt).
   */
  example: I18n3 & { blank?: string };
  /** A Perfekt sentence (one form of haben/sein, then the participle), for the Perfekt fill-in-the-blank question. */
  perfektExample?: I18n3;
  note?: I18n3;
  /** Where you need it in daily life (2-3). German inside the text is in `backticks`. */
  uses?: I18n3[];
  /** Exceptions and common mistakes (1-3), each optionally with a wrong and a right German sentence. */
  pitfalls?: VerbPitfall[];
  /** Ready-made everyday phrases with the verb (3-4). */
  phrases?: VerbPhrase[];
}

export interface VerbPitfall extends I18n3 {
  wrong?: string;
  right?: string;
}

export interface VerbPhrase {
  de: string;
  en: string;
  fa: string;
}
