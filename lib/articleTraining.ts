/** Rules of the der/die/das training (arcade and review). Pure: the random source and the day are passed in. */

/** Right answers that take a noun off the mistakes list (a wrong answer starts the count again). */
export const MISTAKE_CLEAR = 3;

export interface ArticleStats {
  score: number;
  streak: number;
  bestStreak: number;
  /** The mistakes list: nouns answered wrongly, until they are answered right MISTAKE_CLEAR times. */
  wrongWordIds: string[];
  /** Right answers so far, for nouns on the mistakes list. */
  wrongWordHits: Record<string, number>;
}

/** One answer in the arcade (the same pattern as applyResult in lib/verbDrill.ts). */
export function applyArticleAnswer(stats: ArticleStats, wordId: string, correct: boolean): ArticleStats {
  const streak = correct ? stats.streak + 1 : 0;
  const onList = stats.wrongWordIds.includes(wordId);
  const { [wordId]: hits = 0, ...otherHits } = stats.wrongWordHits;
  let { wrongWordIds, wrongWordHits } = stats;
  if (!correct) {
    wrongWordIds = onList ? wrongWordIds : [...wrongWordIds, wordId];
    wrongWordHits = { ...otherHits, [wordId]: 0 };
  } else if (onList) {
    const next = hits + 1;
    if (next >= MISTAKE_CLEAR) {
      wrongWordIds = wrongWordIds.filter((id) => id !== wordId);
      wrongWordHits = otherHits;
    } else wrongWordHits = { ...otherHits, [wordId]: next };
  }
  return {
    score: correct ? stats.score + 1 : stats.score,
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
    wrongWordIds,
    wrongWordHits,
  };
}
