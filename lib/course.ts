import raw from "../data/course/lessons.json";
import { dictationAudio } from "./audio/listeningAudio";
import type { DictationSentence } from "./dictation";
import { getLesson, getLessonExercises } from "./grammar";
import { dictationPool } from "./listening";
import type { ReviewCard } from "./reviewCards";
import { CourseLessonListSchema } from "./schemas/course";
import { topicRefCards } from "./vocabTopics";
import type { CourseLesson } from "../types/course";
import type { GrammarExercise } from "../types/grammar";

/** Server-side loader for the learner's class. /today gets plain props from it. */

// Validated once at module load; throws a ZodError on malformed data.
export const courseLessons: readonly CourseLesson[] = CourseLessonListSchema.parse(raw);

export type TodaySentence = DictationSentence & { src: string | null };

/** Everything /today asks about the class lessons. Shared content (exercises, sentences) is in it once. */
export interface CourseContent {
  lessons: { lesson: number; grammar: string[]; words: string[][]; sentenceIds: string[] }[];
  /** Exercises per grammar lesson, in lesson order. */
  exercises: Record<string, GrammarExercise[]>;
  sentences: TodaySentence[];
}

export function courseContent(cards: readonly ReviewCard[]): CourseContent {
  const used = new Set(courseLessons.flatMap((l) => l.dialogues));
  const dialogueOf = (s: DictationSentence) => (s.id.startsWith("d:") ? s.id.split(":")[1] : "");
  const sentences = dictationPool()
    .filter((s) => used.has(dialogueOf(s)))
    .map((s) => ({ ...s, src: dictationAudio(s).src }));
  return {
    lessons: courseLessons.map((l) => ({
      lesson: l.lesson,
      grammar: l.grammar,
      // One list per topic: a word is asked against others of its own topic.
      words: l.vocabulary.map((ref) => topicRefCards(cards, ref).map((c) => c.id)),
      sentenceIds: sentences.filter((s) => l.dialogues.includes(dialogueOf(s))).map((s) => s.id),
    })),
    exercises: Object.fromEntries(
      [...new Set(courseLessons.flatMap((l) => l.grammar))].map((id) => [id, getLessonExercises(getLesson(id)!)]),
    ),
    sentences,
  };
}
