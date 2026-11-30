import { dictationWords } from "../dictation";
import type { VerbForms } from "../translateCheck";
import type { TranslateLesson } from "../../types/translate";
import type { VocabEntry } from "../../types/vocab";
import type { Problem } from "./rules";

export const MAIN_PASSAGES = 6;

/** Content rules for an Übersetzen lesson that the schema cannot express. */
export function checkTranslateLesson(
  lesson: TranslateLesson,
  ctx: { nouns: ReadonlyMap<string, VocabEntry>; verbIds: ReadonlySet<string>; lessonIds: ReadonlySet<string>; forms: VerbForms },
): Problem[] {
  const out: Problem[] = [];
  const err = (message: string) => out.push({ severity: "error", message });
  const warn = (message: string) => out.push({ severity: "warning", message });

  for (const w of lesson.words) if (!ctx.nouns.has(w)) err(`word "${w}" is not a noun id`);
  for (const v of lesson.verbs) if (!ctx.verbIds.has(v)) err(`verb "${v}" is not a verb id`);
  for (const g of lesson.grammar) if (!ctx.lessonIds.has(g.id)) err(`grammar "${g.id}" is not a grammar lesson id`);
  for (const [name, list] of [["words", lesson.words], ["verbs", lesson.verbs]] as const) {
    if (new Set(list).size !== list.length) err(`${name} has duplicates`);
  }

  const main = lesson.passages.filter((p) => !p.reserve);
  const reserve = lesson.passages.filter((p) => p.reserve);
  if (main.length !== MAIN_PASSAGES) err(`needs ${MAIN_PASSAGES} main passages (has ${main.length})`);
  if (reserve.length === 0) err("needs reserve passages");
  if (lesson.passages.findIndex((p) => p.reserve) < main.length && reserve.length > 0 && lesson.passages.slice(0, main.length).some((p) => p.reserve)) {
    warn("main passages should come before reserve ones");
  }

  const ids = new Set<string>();
  for (const p of lesson.passages) {
    if (!p.id.startsWith(`${lesson.id}-p`)) err(`passage id "${p.id}" should start with "${lesson.id}-p"`);
    if (ids.has(p.id)) err(`duplicate passage id "${p.id}"`);
    ids.add(p.id);
    p.lines.forEach((l, i) => {
      const where = `${p.id} line ${i + 1}`;
      if (new Set(l.de).size !== l.de.length) err(`${where}: duplicate accepted answers`);
      for (const d of l.de) {
        if (/[0-9]/u.test(d)) err(`${where}: no digits in German answers ("${d}")`);
        if (!/[.!?]$/u.test(d)) err(`${where}: answer must end with . ! or ? ("${d}")`);
      }
      if (/[0-9]/u.test(l.fa)) warn(`${where}: digits in the Farsi line`);
    });
  }

  // The main passages together should use every word and verb of the lesson.
  const used = new Set(main.flatMap((p) => p.lines.flatMap((l) => l.de.flatMap((d) => dictationWords(d).map((w) => w.toLowerCase())))));
  for (const id of lesson.words) {
    const n = ctx.nouns.get(id);
    if (!n) continue;
    const forms = [n.word, n.plural ?? ""].filter(Boolean).map((f) => f.toLowerCase());
    if (![...used].some((u) => forms.some((f) => u === f || u.endsWith(f) || u === `${f}n` || u === `${f}s`))) {
      warn(`word "${id}" is not used in a main passage`);
    }
  }
  for (const id of lesson.verbs) {
    const forms = [...ctx.forms].filter(([, vs]) => vs.has(id)).map(([f]) => f);
    if (!forms.some((f) => used.has(f))) warn(`verb "${id}" is not used in a main passage`);
  }
  return out;
}
