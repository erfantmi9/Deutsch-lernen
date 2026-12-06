import { shuffled } from "./shuffle";
import type { Rng } from "./shuffle";

/** Lines shorter than this are too generic ("Danke!") to serve as wrong answers. */
export const MIN_DISTRACTOR_WORDS = 3;

export interface RolePlayLine {
  speaker: string;
  de: string;
}

export interface PoolSource {
  id: string;
  topic: string;
  lines: readonly { de: string }[];
}

const words = (s: string): number => s.trim().split(/\s+/u).filter(Boolean).length;

export const isQuestionLine = (s: string): boolean => s.trim().endsWith("?");

/** The two speakers in order of first appearance. */
export function speakersOf(lines: readonly { speaker: string }[]): string[] {
  return [...new Set(lines.map((l) => l.speaker))];
}

/**
 * Wrong answers for the role-play come from dialogues about a different topic, so they never fit by accident.
 */
export function distractorPool(all: readonly PoolSource[], current: { id: string; topic: string }): string[] {
  const out = new Set<string>();
  for (const d of all) {
    if (d.id === current.id || d.topic === current.topic) continue;
    for (const line of d.lines) {
      if (words(line.de) >= MIN_DISTRACTOR_WORDS) out.add(line.de.trim());
    }
  }
  return [...out];
}

/**
 * The correct reply plus `count - 1` distractors of the same kind (question or statement), in random order.
 * `near`: lines that look like they could fit (the same speaker, elsewhere in this dialogue); one of them comes first,
 * so the learner has to know what the moment calls for, not just which line belongs to the topic.
 */
export function buildChoices(correct: string, pool: readonly string[], rng: Rng, count = 3, near: readonly string[] = []): string[] {
  const nearPick = shuffled(
    near.filter((n) => n !== correct && words(n) >= MIN_DISTRACTOR_WORDS),
    rng,
  ).slice(0, Math.min(1, count - 1));
  const candidates = pool.filter((p) => p !== correct && !nearPick.includes(p));
  const sameKind = candidates.filter((p) => isQuestionLine(p) === isQuestionLine(correct));
  const picked = [...nearPick, ...shuffled(sameKind, rng).slice(0, count - 1 - nearPick.length)];
  if (picked.length < count - 1) {
    const rest = shuffled(
      candidates.filter((p) => !picked.includes(p)),
      rng,
    );
    picked.push(...rest.slice(0, count - 1 - picked.length));
  }
  return shuffled([correct, ...picked], rng);
}

/** Choices for every line the learner has to answer, keyed by line index. */
export function buildRolePlayChoices(
  lines: readonly RolePlayLine[],
  role: string,
  pool: readonly string[],
  rng: Rng,
): Record<number, string[]> {
  const out: Record<number, string[]> = {};
  const own = lines.filter((l) => l.speaker === role).map((l) => l.de.trim());
  lines.forEach((line, i) => {
    if (line.speaker === role) out[i] = buildChoices(line.de, pool, rng, 3, own);
  });
  return out;
}

/** The words of a line, as tiles to put in order (punctuation stays on its word: "Hafermilch?"). */
export const tileWords = (line: string): string[] => line.trim().split(/\s+/u).filter(Boolean);

/** The tiles' order on screen: shuffled, and never already the right order when another order exists. */
export function shuffleTiles(tiles: readonly string[], rng: Rng): number[] {
  const order = tiles.map((_, i) => i);
  if (new Set(tiles).size < 2) return order;
  for (let attempt = 0; attempt < 10; attempt++) {
    const s = shuffled(order, rng);
    if (s.some((idx, pos) => tiles[idx] !== tiles[pos])) return s;
  }
  return [...order.slice(1), order[0]];
}

/** The built sentence is the line: the same words in the same order. */
export const sameSentence = (built: string, line: string): boolean => tileWords(built).join(" ") === tileWords(line).join(" ");
