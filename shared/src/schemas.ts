import { z } from "zod";
import { EVENT_TYPES, JOB_TYPES, PRIORITIES, STAGES, WORK_MODES } from "./constants";

const text = (max: number) => z.string().trim().min(1).max(max);
const dateTime = z.iso.datetime({ offset: true });
// bcrypt only reads the first 72 bytes of a password.
const password = z.string().min(8).refine((v) => new TextEncoder().encode(v).length <= 72, "Maximum 72 bytes");
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const idSchema = z.uuid();

export const registerSchema = z.strictObject({
  name: text(120),
  email,
  password,
  targetRole: text(120).nullish(),
  targetCtcLpa: z.number().min(0).max(9999).nullish(),
});
export const loginSchema = z.strictObject({ email, password: z.string().min(1).max(200) });

const applicationFields = z.strictObject({
  companyName: text(160),
  roleTitle: text(160),
  jobType: z.enum(JOB_TYPES),
  // Internship: INR per month. Full-Time / PPO: LPA.
  ctcOrStipend: z.number().nonnegative().max(9_999_999).nullish(),
  location: z.string().trim().max(160).nullish(),
  workMode: z.enum(WORK_MODES),
  sourcePortal: z.string().trim().max(80).nullish(),
  applyUrl: z.url({ protocol: /^https?$/ }).nullish(),
  priority: z.enum(PRIORITIES),
  appliedDate: z.iso.date().nullish(),
  deadlineAt: dateTime.nullish(),
  notes: z.string().max(5000).nullish(),
});

export const createApplicationSchema = applicationFields.extend({
  priority: z.enum(PRIORITIES).default("Medium"),
  stage: z.enum(STAGES).default("Wishlist"),
});
// stage and position can only change through the move endpoint.
export const updateApplicationSchema = applicationFields.partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field");

export const moveApplicationSchema = z.strictObject({
  stage: z.enum(STAGES),
  previousId: idSchema.nullish(), // card directly above the drop position
  nextId: idSchema.nullish(), // card directly below the drop position
});

export const applicationFiltersSchema = z.object({
  stage: z.enum(STAGES).optional(),
  job_type: z.enum(JOB_TYPES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  work_mode: z.enum(WORK_MODES).optional(),
  q: z.string().trim().max(100).optional(),
});

const eventFields = z.strictObject({
  eventType: z.enum(EVENT_TYPES),
  title: text(200),
  scheduledAt: dateTime,
  reminderOffsetHours: z.number().int().min(0).max(720),
  notes: z.string().max(5000).nullish(),
});
export const createEventSchema = eventFields.extend({
  applicationId: idSchema,
  reminderOffsetHours: eventFields.shape.reminderOffsetHours.default(24),
});
export const updateEventSchema = eventFields.partial()
  .extend({ completed: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field");
export const eventFiltersSchema = z.object({
  applicationId: idSchema.optional(),
  completed: z.enum(["true", "false"]).optional(),
});
