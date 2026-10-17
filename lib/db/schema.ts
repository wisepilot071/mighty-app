import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const timestamps = {
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
};

export const users = sqliteTable("users", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  dailyEndTime: text("daily_end_time").notNull().default("23:00"),
  earliestStudyStart: text("earliest_study_start").notNull().default("18:00"),
  protectedBreaks: text("protected_breaks", { mode: "json" })
    .notNull()
    .$type<{ label: string; start: string; end: string }[]>()
    .default(sql`'[{"label":"Dinner","start":"20:30","end":"21:00"}]'`),
  weeklyTargetMinutes: integer("weekly_target_minutes").notNull().default(600),
  bufferPercent: integer("buffer_percent").notNull().default(15),
  minBlockMinutes: integer("min_block_minutes").notNull().default(20),
  maxBlockMinutes: integer("max_block_minutes").notNull().default(60),
  maxDailySubjects: integer("max_daily_subjects").notNull().default(4),
  energyToday: integer("energy_today"),
  avatar: text("avatar"),
  onboardingComplete: integer("onboarding_complete", { mode: "boolean" })
    .notNull()
    .default(false),
  ...timestamps,
});

export const subjects = sqliteTable("subjects", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  name: text("name").notNull(),
  color: text("color").notNull().default("#6366f1"),
  icon: text("icon").notNull().default("book"),
  priority: text("priority").notNull().default("P2"),
  targetHoursPerWeek: real("target_hours_per_week").notNull().default(2),
  description: text("description"),
  recurringRequirements: text("recurring_requirements", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .default(sql`'[]'`),
  order: integer("order").notNull().default(0),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  ...timestamps,
});

export const topics = sqliteTable("topics", {
  id: id(),
  subjectId: text("subject_id")
    .notNull()
    .references(() => subjects.id),
  name: text("name").notNull(),
  status: text("status").notNull().default("NOT_STARTED"),
  confidence: integer("confidence"),
  firstStudied: text("first_studied"),
  lastStudied: text("last_studied"),
  nextReview: text("next_review"),
  reviewCount: integer("review_count").notNull().default(0),
  intervalDays: integer("interval_days"),
  weakNotes: text("weak_notes"),
  strongNotes: text("strong_notes"),
  order: integer("order").notNull().default(0),
  ...timestamps,
});

export const tasks = sqliteTable("tasks", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  subjectId: text("subject_id").references(() => subjects.id),
  topicId: text("topic_id").references(() => topics.id),
  title: text("title").notNull(),
  description: text("description"),
  taskType: text("task_type").notNull().default("PRACTICE"),
  priority: text("priority").notNull().default("P2"),
  estimatedMinutes: integer("estimated_minutes").notNull().default(30),
  actualMinutes: integer("actual_minutes"),
  deadline: text("deadline"),
  status: text("status").notNull().default("NOT_STARTED"),
  scheduledDate: text("scheduled_date"),
  scheduledStart: text("scheduled_start"),
  scheduledEnd: text("scheduled_end"),
  source: text("source").notNull().default("MANUAL"),
  parentTaskId: text("parent_task_id"),
  missedReason: text("missed_reason"),
  order: integer("order").notNull().default(0),
  ...timestamps,
});

export const calendarEvents = sqliteTable("calendar_events", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  date: text("date").notNull(),
  title: text("title").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  eventType: text("event_type").notNull().default("CLASS"),
  location: text("location"),
  source: text("source").notNull().default("MANUAL"),
  confirmed: integer("confirmed", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const studySessions = sqliteTable("study_sessions", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  taskId: text("task_id").references(() => tasks.id),
  startedAt: text("started_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  endedAt: text("ended_at"),
  actualMinutes: integer("actual_minutes"),
  completionStatus: text("completion_status").notNull().default("IN_PROGRESS"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const learningLogs = sqliteTable("learning_logs", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  topicId: text("topic_id").references(() => topics.id),
  taskId: text("task_id"),
  whatLearned: text("what_learned"),
  confidence: integer("confidence"),
  recallResult: text("recall_result"),
  date: text("date")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const revisionItems = sqliteTable("revision_items", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  topicId: text("topic_id")
    .notNull()
    .references(() => topics.id),
  reviewDate: text("review_date").notNull(),
  intervalDays: integer("interval_days").notNull(),
  confidence: integer("confidence"),
  status: text("status").notNull().default("PENDING"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const weeklyPlans = sqliteTable("weekly_plans", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  weekStart: text("week_start").notNull(),
  generatedAt: text("generated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  capacityMinutes: integer("capacity_minutes").notNull(),
  plannedMinutes: integer("planned_minutes").notNull(),
  completionRate: real("completion_rate"),
  data: text("data", { mode: "json" }),
});

export const dailyCheckins = sqliteTable("daily_checkins", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  date: text("date").notNull(),
  energy: integer("energy"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const duoMessages = sqliteTable("duo_messages", {
  id: id(),
  fromUserId: text("from_user_id")
    .notNull()
    .references(() => users.id),
  toUserId: text("to_user_id").references(() => users.id),
  type: text("type").notNull(),
  taskId: text("task_id"),
  message: text("message"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const kv = sqliteTable("kv", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const alertsSent = sqliteTable("alerts_sent", {
  key: text("key").primaryKey(),
  sentAt: text("sent_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});
