import type { CourseContent } from "./course";
import type { LessonPool } from "./todaySession";

/** The pools the session is built from, per class lesson. Free of content data, so the client can use it. */
export function lessonPools(content: CourseContent): ReadonlyMap<number, LessonPool> {
  return new Map(
    content.lessons.map((l) => [
      l.lesson,
      { exercises: l.grammar.flatMap((id) => content.exercises[id]), wordIds: [...new Set(l.words.flat())], sentenceIds: l.sentenceIds },
    ]),
  );
}
