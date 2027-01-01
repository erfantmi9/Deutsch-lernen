import { z } from "zod";
import { COURSE_LESSONS } from "../../types/course";
import { TextSchema } from "./common";

export const CourseLessonSchema = z.object({
  lesson: z.number().int().min(1).max(COURSE_LESSONS),
  grammar: z.array(TextSchema).min(1),
  vocabulary: z.array(TextSchema).min(1),
  dialogues: z.array(TextSchema).min(1),
});

export const CourseLessonListSchema = z.array(CourseLessonSchema);
