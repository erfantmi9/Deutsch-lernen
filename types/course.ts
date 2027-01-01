/** What one unit of the app's path covers, in ids of its content (data/course/units.json). Its name is in the messages (Units.names). */
export interface CourseUnit {
  /** 1 to COURSE_UNITS. */
  unit: number;
  /** Grammar lesson ids. */
  grammar: string[];
  /** Vocabulary topics, `topic` or `topic:subgroup`. */
  vocabulary: string[];
  /** Dialogue ids. */
  dialogues: string[];
}

export const COURSE_UNITS = 12;

/** 1, 2, … COURSE_UNITS. */
export const UNIT_NUMBERS: readonly number[] = Array.from({ length: COURSE_UNITS }, (_, i) => i + 1);
