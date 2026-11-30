import { z } from "zod";
import { I18n2Schema, I18n3Schema, TextSchema } from "./common";
import { LESSON_VERBS, LESSON_WORDS } from "../../types/translate";

export const TranslateLineSchema = z.object({
  fa: TextSchema,
  en: TextSchema,
  de: z.array(TextSchema).min(1),
});

export const TranslatePassageSchema = z.object({
  id: TextSchema,
  reserve: z.boolean(),
  lines: z.array(TranslateLineSchema).min(2).max(3),
});

export const TranslateLessonSchema = z.object({
  id: TextSchema,
  order: z.number().int().positive(),
  title: I18n3Schema,
  words: z.array(TextSchema).length(LESSON_WORDS),
  verbs: z.array(TextSchema).length(LESSON_VERBS),
  grammar: z
    .array(z.object({ id: TextSchema, tip: I18n2Schema, example: I18n3Schema }))
    .min(1)
    .max(2),
  passages: z.array(TranslatePassageSchema).min(1),
});

export const TranslateLessonListSchema = z.array(TranslateLessonSchema);
