/** What one lesson of the learner's German class covers, in ids of this app's content (data/course/lessons.json). */
export interface CourseLesson {
  /** 1 to COURSE_LESSONS. */
  lesson: number;
  /** Grammar lesson ids. */
  grammar: string[];
  /** Vocabulary topics, `topic` or `topic:subgroup`. */
  vocabulary: string[];
  /** Dialogue ids. */
  dialogues: string[];
}

export const COURSE_LESSONS = 12;
