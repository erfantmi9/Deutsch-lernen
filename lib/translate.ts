import t01 from "../data/translate/t01.json";
import t02 from "../data/translate/t02.json";
import t03 from "../data/translate/t03.json";
import t04 from "../data/translate/t04.json";
import t05 from "../data/translate/t05.json";
import t06 from "../data/translate/t06.json";
import t07 from "../data/translate/t07.json";
import t08 from "../data/translate/t08.json";
import { TranslateLessonListSchema } from "./schemas/translate";
import type { TranslateLesson } from "../types/translate";

// Validated once at module load; throws a ZodError on malformed data.
export const translateLessons: readonly TranslateLesson[] = [
  ...TranslateLessonListSchema.parse([t01, t02, t03, t04, t05, t06, t07, t08]),
].sort((a, b) => a.order - b.order);

const byId: ReadonlyMap<string, TranslateLesson> = new Map(translateLessons.map((l) => [l.id, l]));

export function getTranslateLesson(id: string): TranslateLesson | undefined {
  return byId.get(id);
}

export function nextTranslateLesson(id: string): TranslateLesson | null {
  const i = translateLessons.findIndex((l) => l.id === id);
  return i === -1 ? null : (translateLessons[i + 1] ?? null);
}
