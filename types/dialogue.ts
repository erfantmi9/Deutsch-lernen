import type { I18n3 } from "./common";
import type { Scene } from "./listening";

export const DIALOGUE_TOPICS = [
  "introduce",
  "order-food",
  "shopping",
  "directions",
  "appointment",
  "form",
  "phone",
  "family",
  "daily-routine",
  "weather",
  "health",
  "transport",
  "housing",
  "work",
  "authorities",
] as const;
export type DialogueTopic = (typeof DIALOGUE_TOPICS)[number];

export interface DialogueLine {
  speaker: string;
  de: string;
  en: string;
  fa: string;
}

export interface QuizQuestion {
  question: I18n3;
  /** German answer options (language-neutral for the reader). */
  options: string[];
  answer: string;
}

export interface Dialogue {
  id: string;
  topic: DialogueTopic;
  title: I18n3;
  setting: I18n3;
  /** Exactly two speakers, MIN_DIALOGUE_LINES to MAX_DIALOGUE_LINES lines. */
  lines: DialogueLine[];
  /** `noun:<id>` or `verb:<id>`: vocabulary used in the dialogue. */
  vocabIds?: string[];
  grammarLessonIds?: string[];
  /** Exactly four comprehension questions. */
  quiz: QuizQuestion[];
  /** Where it takes place: the background sound when listening. */
  scene: Scene;
  /** On the phone: the speaker heard through the telephone (the learner is with the other one). */
  phoneSpeaker?: string;
}

export const MIN_DIALOGUE_LINES = 6;
export const MAX_DIALOGUE_LINES = 16;
export const QUIZ_QUESTIONS = 4;
