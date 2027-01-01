import { COURSE_UNITS } from "../../types/course";
import type { CourseUnit } from "../../types/course";
import { parseTopicRef } from "../vocabTopics";
import type { Problem } from "./rules";

/** Every unit 1 to COURSE_UNITS once, in order, and only ids that exist. */
export function checkCourse(
  units: readonly CourseUnit[],
  ctx: { grammarIds: ReadonlySet<string>; dialogueIds: ReadonlySet<string> },
): { id: string; problem: Problem }[] {
  const out: { id: string; problem: Problem }[] = [];
  const err = (id: string, message: string) => out.push({ id, problem: { severity: "error", message } });

  const numbers = units.map((u) => u.unit).join(",");
  const expected = Array.from({ length: COURSE_UNITS }, (_, i) => i + 1).join(",");
  if (numbers !== expected) err("-", `units must be ${expected} (found ${numbers})`);

  for (const u of units) {
    const id = `unit ${u.unit}`;
    for (const g of u.grammar) if (!ctx.grammarIds.has(g)) err(id, `grammar "${g}" is not a grammar lesson id`);
    for (const v of u.vocabulary) if (!parseTopicRef(v)) err(id, `vocabulary "${v}" is not a topic or topic:subgroup`);
    for (const d of u.dialogues) if (!ctx.dialogueIds.has(d)) err(id, `dialogue "${d}" is not a dialogue id`);
    for (const [name, list] of [["grammar", u.grammar], ["vocabulary", u.vocabulary], ["dialogues", u.dialogues]] as const) {
      if (new Set(list).size !== list.length) err(id, `${name} has duplicates`);
    }
  }
  return out;
}
