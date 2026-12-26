import { z } from "zod";

export const JOB_TYPES = ["Internship", "Full-Time", "PPO"] as const;
export const WORK_MODES = ["Onsite", "Hybrid", "Remote"] as const;
export const STAGES = ["Wishlist", "Applied", "OA", "Technical", "HR", "Offer", "Rejected"] as const;
export const PRIORITIES = ["Low", "Medium", "High"] as const;
export const EVENT_TYPES = ["Deadline", "OA", "Interview", "FollowUp", "Other"] as const;
export const CHANNELS = ["Email", "Push", "InApp"] as const;
export const NOTIFICATION_STATUSES = ["Pending", "Sent", "Failed"] as const;

export const jobTypeSchema = z.enum(JOB_TYPES);
export const stageSchema = z.enum(STAGES);

export const applicationInputSchema = z.object({
  companyName: z.string().trim().min(1).max(160),
  roleTitle: z.string().trim().min(1).max(160),
  jobType: jobTypeSchema,
  // Internship: INR per month. Full-Time / PPO: LPA.
  ctcOrStipend: z.number().nonnegative().max(9_999_999).nullish(),
  location: z.string().trim().max(160).nullish(),
  workMode: z.enum(WORK_MODES),
  sourcePortal: z.string().trim().max(80).nullish(),
  applyUrl: z.url({ protocol: /^https?$/ }).nullish(),
  stage: stageSchema.default("Wishlist"),
  priority: z.enum(PRIORITIES).default("Medium"),
  appliedDate: z.iso.date().nullish(),
  deadlineAt: z.iso.datetime({ offset: true }).nullish(),
  notes: z.string().max(5000).nullish(),
  positionIndex: z.number().finite(),
});

export type ApplicationInput = z.infer<typeof applicationInputSchema>;
export type JobType = z.infer<typeof jobTypeSchema>;
export type Stage = z.infer<typeof stageSchema>;

export function formatCompensation(amount: number, jobType: JobType): string {
  const value = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(amount);
  return jobType === "Internship" ? `₹${value}/month` : `₹${value} LPA`;
}
