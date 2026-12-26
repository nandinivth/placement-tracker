import { sql } from "drizzle-orm";
import {
  check, date, doublePrecision, foreignKey, index, integer, numeric, pgEnum,
  pgTable, text, timestamp, unique, uniqueIndex, uuid, varchar,
} from "drizzle-orm/pg-core";
import {
  CHANNELS, EVENT_TYPES, JOB_TYPES, NOTIFICATION_STATUSES, PRIORITIES, STAGES, WORK_MODES,
} from "@tracker/shared";

export const jobTypeEnum = pgEnum("job_type", JOB_TYPES);
export const workModeEnum = pgEnum("work_mode", WORK_MODES);
export const stageEnum = pgEnum("application_stage", STAGES);
export const priorityEnum = pgEnum("priority", PRIORITIES);
export const eventTypeEnum = pgEnum("event_type", EVENT_TYPES);
export const channelEnum = pgEnum("notification_channel", CHANNELS);
export const notificationStatusEnum = pgEnum("notification_status", NOTIFICATION_STATUSES);

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 254 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  targetRole: varchar("target_role", { length: 120 }),
  targetCtcLpa: numeric("target_ctc_lpa", { precision: 6, scale: 2, mode: "number" }),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("users_email_lower_uq").on(sql`lower(${t.email})`),
]);

export const applications = pgTable("applications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  companyName: varchar("company_name", { length: 160 }).notNull(),
  roleTitle: varchar("role_title", { length: 160 }).notNull(),
  jobType: jobTypeEnum("job_type").notNull(),
  // Internship: INR per month. Full-Time / PPO: LPA.
  ctcOrStipend: numeric("ctc_or_stipend", { precision: 12, scale: 2, mode: "number" }),
  location: varchar("location", { length: 160 }),
  workMode: workModeEnum("work_mode").notNull(),
  sourcePortal: varchar("source_portal", { length: 80 }),
  applyUrl: text("apply_url"),
  stage: stageEnum("stage").notNull().default("Wishlist"),
  priority: priorityEnum("priority").notNull().default("Medium"),
  appliedDate: date("applied_date"),
  deadlineAt: timestamptz("deadline_at"),
  notes: text("notes"),
  positionIndex: doublePrecision("position_index").notNull(),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
  updatedAt: timestamptz("updated_at").notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  // Target for the composite foreign key that keeps event ownership consistent.
  unique("applications_id_user_uq").on(t.id, t.userId),
  index("applications_board_idx").on(t.userId, t.stage, t.positionIndex),
  index("applications_deadline_idx").on(t.userId, t.deadlineAt),
  check("applications_amount_nonneg", sql`${t.ctcOrStipend} >= 0`),
]);

export const applicationEvents = pgTable("application_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  applicationId: uuid("application_id").notNull(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventType: eventTypeEnum("event_type").notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  scheduledAt: timestamptz("scheduled_at").notNull(),
  completedAt: timestamptz("completed_at"),
  reminderOffsetHours: integer("reminder_offset_hours").notNull().default(24),
  notes: text("notes"),
}, (t) => [
  foreignKey({
    name: "application_events_application_owner_fk",
    columns: [t.applicationId, t.userId],
    foreignColumns: [applications.id, applications.userId],
  }).onDelete("cascade"),
  unique("application_events_id_user_uq").on(t.id, t.userId),
  index("application_events_application_idx").on(t.applicationId),
  index("application_events_user_schedule_idx").on(t.userId, t.scheduledAt),
  index("application_events_pending_idx").on(t.scheduledAt).where(sql`${t.completedAt} is null`),
  check("application_events_offset_nonneg", sql`${t.reminderOffsetHours} >= 0`),
]);

export const statusHistory = pgTable("status_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
  fromStage: stageEnum("from_stage"), // null for the initial entry
  toStage: stageEnum("to_stage").notNull(),
  changedAt: timestamptz("changed_at").notNull().defaultNow(),
}, (t) => [
  index("status_history_application_idx").on(t.applicationId, t.changedAt),
  check("status_history_stage_changed", sql`${t.fromStage} is distinct from ${t.toStage}`),
]);

export const notificationLogs = pgTable("notification_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id").notNull(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  channel: channelEnum("channel").notNull(),
  sentAt: timestamptz("sent_at"),
  status: notificationStatusEnum("status").notNull().default("Pending"),
}, (t) => [
  foreignKey({
    name: "notification_logs_event_owner_fk",
    columns: [t.eventId, t.userId],
    foreignColumns: [applicationEvents.id, applicationEvents.userId],
  }).onDelete("cascade"),
  index("notification_logs_user_idx").on(t.userId, t.sentAt),
  // One row per event and channel makes reminder sends idempotent.
  uniqueIndex("notification_logs_event_channel_uq").on(t.eventId, t.channel),
]);

export const refreshTokens = pgTable("refresh_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  familyId: uuid("family_id").notNull(), // one family per login
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  expiresAt: timestamptz("expires_at").notNull(),
  revokedAt: timestamptz("revoked_at"),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("refresh_tokens_hash_uq").on(t.tokenHash),
  index("refresh_tokens_family_idx").on(t.familyId),
  index("refresh_tokens_user_idx").on(t.userId),
]);
