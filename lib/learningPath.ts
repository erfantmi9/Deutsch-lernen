/** The daily goal, and the sections that count as learning pages. Pure. */

export const GOAL_CHOICES = [10, 20, 40] as const;
export type DailyGoal = (typeof GOAL_CHOICES)[number];
export const DEFAULT_GOAL: DailyGoal = 20;

export const isGoal = (n: unknown): n is DailyGoal => (GOAL_CHOICES as readonly unknown[]).includes(n);

/** 0 to 1. */
export function goalFraction(todayCount: number, goal: number): number {
  return goal <= 0 ? 0 : Math.min(1, Math.max(0, todayCount) / goal);
}

/** Paths worth offering as "continue where you left off": a real learning page, not the home page or the settings-like pages. */
const RESUMABLE = ["arcade", "verbs", "sentences", "grammar", "vocabulary", "numbers", "dialogues", "reading", "review", "listen", "speak", "translate", "exam"] as const;
export type ResumeSection = (typeof RESUMABLE)[number];

/** Returns the section of a locale-less pathname when it can be resumed, otherwise null. */
export function resumeSection(pathname: string): ResumeSection | null {
  const seg = pathname.split("/").filter(Boolean)[0];
  return (RESUMABLE as readonly string[]).includes(seg) ? (seg as ResumeSection) : null;
}
