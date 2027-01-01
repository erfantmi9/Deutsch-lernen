import { z } from "zod";
import { COURSE_UNITS } from "../../types/course";
import { TextSchema } from "./common";

export const CourseUnitSchema = z.object({
  unit: z.number().int().min(1).max(COURSE_UNITS),
  grammar: z.array(TextSchema).min(1),
  vocabulary: z.array(TextSchema).min(1),
  dialogues: z.array(TextSchema).min(1),
});

export const CourseUnitListSchema = z.array(CourseUnitSchema);
