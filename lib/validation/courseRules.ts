import { COURSE_LESSONS } from "../../types/course";
import type { CourseLesson } from "../../types/course";
import { parseTopicRef } from "../vocabTopics";
import type { Problem } from "./rules";

/** Every lesson 1 to COURSE_LESSONS once, in order, and only ids that exist. */
export function checkCourse(
  lessons: readonly CourseLesson[],
  ctx: { grammarIds: ReadonlySet<string>; dialogueIds: ReadonlySet<string> },
): { id: string; problem: Problem }[] {
  const out: { id: string; problem: Problem }[] = [];
  const err = (id: string, message: string) => out.push({ id, problem: { severity: "error", message } });

  const numbers = lessons.map((l) => l.lesson).join(",");
  const expected = Array.from({ length: COURSE_LESSONS }, (_, i) => i + 1).join(",");
  if (numbers !== expected) err("-", `lessons must be ${expected} (found ${numbers})`);

  for (const l of lessons) {
    const id = `lesson ${l.lesson}`;
    for (const g of l.grammar) if (!ctx.grammarIds.has(g)) err(id, `grammar "${g}" is not a grammar lesson id`);
    for (const v of l.vocabulary) if (!parseTopicRef(v)) err(id, `vocabulary "${v}" is not a topic or topic:subgroup`);
    for (const d of l.dialogues) if (!ctx.dialogueIds.has(d)) err(id, `dialogue "${d}" is not a dialogue id`);
    for (const [name, list] of [["grammar", l.grammar], ["vocabulary", l.vocabulary], ["dialogues", l.dialogues]] as const) {
      if (new Set(list).size !== list.length) err(id, `${name} has duplicates`);
    }
  }
  return out;
}
