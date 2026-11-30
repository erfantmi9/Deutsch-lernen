import type { I18n2, I18n3 } from "./common";

/** One Farsi line to translate, with every accepted German translation (the first is the model answer). */
export interface TranslateLine {
  fa: string;
  en: string;
  de: string[];
}

/** 2–3 lines that belong together. Reserve passages are only used to practise a mistake again. */
export interface TranslatePassage {
  id: string;
  reserve: boolean;
  lines: TranslateLine[];
}

export interface TranslateGrammarPoint {
  /** Grammar lesson id. */
  id: string;
  tip: I18n2;
  example: I18n3;
}

export interface TranslateLesson {
  id: string;
  order: number;
  title: I18n3;
  /** Noun ids (data/vocab). */
  words: string[];
  /** Verb ids (data/verbs). */
  verbs: string[];
  grammar: TranslateGrammarPoint[];
  passages: TranslatePassage[];
}

export const LESSON_WORDS = 10;
export const LESSON_VERBS = 5;
