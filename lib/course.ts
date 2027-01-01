import raw from "../data/course/units.json";
import { dictationAudio } from "./audio/listeningAudio";
import type { DictationSentence } from "./dictation";
import { getLesson, getLessonExercises } from "./grammar";
import { dictationPool } from "./listening";
import type { ReviewCard } from "./reviewCards";
import { CourseUnitListSchema } from "./schemas/course";
import { topicRefCards } from "./vocabTopics";
import type { CourseUnit } from "../types/course";
import type { GrammarExercise } from "../types/grammar";

/** Server-side loader for the path of units. /today gets plain props from it. */

// Validated once at module load; throws a ZodError on malformed data.
export const courseUnits: readonly CourseUnit[] = CourseUnitListSchema.parse(raw);

export type TodaySentence = DictationSentence & { src: string | null };

/** Everything /today asks about the units. Shared content (exercises, sentences) is in it once. */
export interface CourseContent {
  units: { unit: number; grammar: string[]; words: string[][]; sentenceIds: string[] }[];
  /** Exercises per grammar lesson, in lesson order. */
  exercises: Record<string, GrammarExercise[]>;
  sentences: TodaySentence[];
}

export function courseContent(cards: readonly ReviewCard[]): CourseContent {
  const used = new Set(courseUnits.flatMap((u) => u.dialogues));
  const dialogueOf = (s: DictationSentence) => (s.id.startsWith("d:") ? s.id.split(":")[1] : "");
  const sentences = dictationPool()
    .filter((s) => used.has(dialogueOf(s)))
    .map((s) => ({ ...s, src: dictationAudio(s).src }));
  return {
    units: courseUnits.map((u) => ({
      unit: u.unit,
      grammar: u.grammar,
      // One list per topic: a word is asked against others of its own topic.
      words: u.vocabulary.map((ref) => topicRefCards(cards, ref).map((c) => c.id)),
      sentenceIds: sentences.filter((s) => u.dialogues.includes(dialogueOf(s))).map((s) => s.id),
    })),
    exercises: Object.fromEntries(
      [...new Set(courseUnits.flatMap((u) => u.grammar))].map((id) => [id, getLessonExercises(getLesson(id)!)]),
    ),
    sentences,
  };
}
