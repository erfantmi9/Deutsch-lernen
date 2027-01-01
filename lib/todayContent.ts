import type { CourseContent } from "./course";
import type { UnitPool } from "./todaySession";

/** The pools the session is built from, per unit. Free of content data, so the client can use it. */
export function unitPools(content: CourseContent): ReadonlyMap<number, UnitPool> {
  return new Map(
    content.units.map((u) => [
      u.unit,
      { exercises: u.grammar.flatMap((id) => content.exercises[id]), wordIds: [...new Set(u.words.flat())], sentenceIds: u.sentenceIds },
    ]),
  );
}
