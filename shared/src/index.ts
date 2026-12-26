import type { z } from "zod";
import type { JOB_TYPES, STAGES } from "./constants";
import type { createApplicationSchema } from "./schemas";

export * from "./constants";
export * from "./schemas";

export type ApplicationInput = z.infer<typeof createApplicationSchema>;
export type JobType = (typeof JOB_TYPES)[number];
export type Stage = (typeof STAGES)[number];

export function formatCompensation(amount: number, jobType: JobType): string {
  const value = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(amount);
  return jobType === "Internship" ? `₹${value}/month` : `₹${value} LPA`;
}
