import { pgTable, text, integer, doublePrecision, boolean, jsonb, index, uniqueIndex, bigint, primaryKey } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

// Timestamps are stored as ISO-8601 text (UTC, with a Z) so they sort and compare as strings,
// the same way the app's date columns ("YYYY-MM-DD") already do.
const NOW = sql`to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
const ts = (name: string) => text(name).notNull().default(NOW);

const timestamps = {
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
};

/**
 * One row per student. Everything a student owns hangs off users.id with ON DELETE CASCADE,
 * so deleting the user deletes all of their data.
 */
export const users = pgTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    /** Random, non-guessable handle. Never used to look anyone up from a request. */
    slug: text("slug").notNull().unique(),
    /** Identity from Nexus (get_me). Only a valid Nexus token for this account can reach this row. */
    nexusEnrollmentNo: text("nexus_enrollment_no"),
    nexusEmail: text("nexus_email"),
    /** scrypt hash of the password the student chose, so they can come back without pasting their token again. */
    passwordHash: text("password_hash"),
    /** scrypt hash of the one-time recovery code (shown once): lets a student reset a forgotten password without the Nexus token */
    recoveryHash: text("recovery_hash"),
    program: text("program"),
    batch: text("batch"),
    currentTerm: text("current_term"),
    lastSyncAt: text("last_sync_at"),
    timezone: text("timezone").notNull().default("Asia/Kolkata"),
    dailyEndTime: text("daily_end_time").notNull().default("23:00"),
    earliestStudyStart: text("earliest_study_start").notNull().default("18:00"),
    protectedBreaks: jsonb("protected_breaks")
      .notNull()
      .$type<{ label: string; start: string; end: string }[]>()
      .default(sql`'[{"label":"Dinner","start":"20:30","end":"21:00"}]'::jsonb`),
    weeklyTargetMinutes: integer("weekly_target_minutes").notNull().default(600),
    bufferPercent: integer("buffer_percent").notNull().default(15),
    minBlockMinutes: integer("min_block_minutes").notNull().default(20),
    maxBlockMinutes: integer("max_block_minutes").notNull().default(60),
    maxDailySubjects: integer("max_daily_subjects").notNull().default(4),
    energyToday: integer("energy_today"),
    avatar: text("avatar"),
    onboardingComplete: boolean("onboarding_complete").notNull().default(false),
    /** Whether classmates can find this student by name and invite them to study together. Names only, nothing else. */
    showInDirectory: boolean("show_in_directory").notNull().default(true),
    lastSeenAt: text("last_seen_at"),
    /** When the student last opened their notifications; anything newer counts as new. */
    notificationsSeenAt: text("notifications_seen_at"),
    /** SHA-256 of the secret in the student's private calendar feed link (phone calendar sync). Null = feed off. */
    calendarFeedHash: text("calendar_feed_hash"),
    /** Random value the feed link is derived from (HMAC with the server key), so Settings can show the link again. */
    calendarFeedSalt: text("calendar_feed_salt"),
    ...timestamps,
  },
  (t) => [uniqueIndex("users_enrollment_idx").on(t.nexusEnrollmentNo), uniqueIndex("users_calendar_feed_idx").on(t.calendarFeedHash)]
);

/** The student's Nexus token, encrypted (AES-256-GCM). Kept apart from users so it is never selected by accident. */
export const nexusCredentials = pgTable("nexus_credentials", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenEnc: text("token_enc").notNull(),
  iv: text("iv").notNull(),
  tag: text("tag").notNull(),
  createdAt: ts("created_at"),
  lastOkAt: text("last_ok_at"),
  lastError: text("last_error"),
});

/** Login sessions. id is the SHA-256 of the cookie value, so a database leak does not leak live sessions. */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: ts("created_at"),
    lastSeenAt: ts("last_seen_at"),
    expiresAt: text("expires_at").notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)]
);

/** Fixed-window counters for rate limiting (login attempts, chat messages, syncs). */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: bigint("window_start", { mode: "number" }).notNull(),
});

/** The last Nexus snapshot for each student (courses, marks, attendance, unsubmitted work). */
export const nexusSnapshots = pgTable("nexus_snapshots", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  data: jsonb("data").notNull(),
  syncedAt: text("synced_at").notNull(),
});

export const subjects = pgTable(
  "subjects",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Nexus course this subject was created from; null for subjects the student added by hand. */
    nexusCourseId: text("nexus_course_id"),
    term: text("term"),
    name: text("name").notNull(),
    color: text("color").notNull().default("#6366f1"),
    icon: text("icon").notNull().default("book"),
    /** The student's own choice: P0 = focus subject, P1 = needs extra work, P2 = normal, P3 = low. */
    priority: text("priority").notNull().default("P2"),
    targetHoursPerWeek: doublePrecision("target_hours_per_week").notNull().default(2),
    description: text("description"),
    recurringRequirements: jsonb("recurring_requirements").notNull().$type<string[]>().default(sql`'[]'::jsonb`),
    order: integer("order").notNull().default(0),
    archived: boolean("archived").notNull().default(false),
    ...timestamps,
  },
  (t) => [index("subjects_user_idx").on(t.userId), uniqueIndex("subjects_user_course_idx").on(t.userId, t.nexusCourseId)]
);

export const topics = pgTable(
  "topics",
  {
    id: id(),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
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
  },
  (t) => [index("topics_subject_idx").on(t.subjectId)]
);

export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    subjectId: text("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    topicId: text("topic_id").references(() => topics.id, { onDelete: "set null" }),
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
  },
  (t) => [index("tasks_user_status_idx").on(t.userId, t.status), index("tasks_user_sched_idx").on(t.userId, t.scheduledDate), index("tasks_subject_idx").on(t.subjectId)]
);

export const calendarEvents = pgTable(
  "calendar_events",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    title: text("title").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    eventType: text("event_type").notNull().default("CLASS"),
    location: text("location"),
    source: text("source").notNull().default("MANUAL"),
    confirmed: boolean("confirmed").notNull().default(true),
    createdAt: ts("created_at"),
  },
  (t) => [index("events_user_date_idx").on(t.userId, t.date)]
);

export const studySessions = pgTable(
  "study_sessions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
    startedAt: ts("started_at"),
    endedAt: text("ended_at"),
    actualMinutes: integer("actual_minutes"),
    completionStatus: text("completion_status").notNull().default("IN_PROGRESS"),
    createdAt: ts("created_at"),
  },
  (t) => [index("sessions_study_user_idx").on(t.userId, t.startedAt)]
);

export const learningLogs = pgTable(
  "learning_logs",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    topicId: text("topic_id").references(() => topics.id, { onDelete: "set null" }),
    taskId: text("task_id"),
    whatLearned: text("what_learned"),
    confidence: integer("confidence"),
    recallResult: text("recall_result"),
    date: text("date").notNull().default(NOW),
    createdAt: ts("created_at"),
  },
  (t) => [index("logs_user_idx").on(t.userId)]
);

export const revisionItems = pgTable(
  "revision_items",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    reviewDate: text("review_date").notNull(),
    intervalDays: integer("interval_days").notNull(),
    confidence: integer("confidence"),
    status: text("status").notNull().default("PENDING"),
    createdAt: ts("created_at"),
  },
  (t) => [index("revision_user_status_idx").on(t.userId, t.status)]
);

export const weeklyPlans = pgTable("weekly_plans", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  weekStart: text("week_start").notNull(),
  generatedAt: ts("generated_at"),
  capacityMinutes: integer("capacity_minutes").notNull(),
  plannedMinutes: integer("planned_minutes").notNull(),
  completionRate: doublePrecision("completion_rate"),
  data: jsonb("data"),
});

export const dailyCheckins = pgTable("daily_checkins", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  energy: integer("energy"),
  createdAt: ts("created_at"),
});

/**
 * Study buddies: an invite from one student to another, and (once accepted) the link between them.
 * One row per pair, whichever direction the invite went. Everything that touches this table first checks that the
 * signed-in student is one of the two people on the row.
 */
export const studyBuddies = pgTable(
  "study_buddies",
  {
    id: id(),
    requesterId: text("requester_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    addresseeId: text("addressee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** PENDING, ACCEPTED or DECLINED */
    status: text("status").notNull().default("PENDING"),
    createdAt: ts("created_at"),
    respondedAt: text("responded_at"),
  },
  (t) => [
    uniqueIndex("study_buddies_pair_idx").on(sql`least(${t.requesterId}, ${t.addresseeId})`, sql`greatest(${t.requesterId}, ${t.addresseeId})`),
    index("study_buddies_requester_idx").on(t.requesterId, t.status),
    index("study_buddies_addressee_idx").on(t.addresseeId, t.status),
  ]
);

/** A shared focus session between two buddies. Only when it started, how long it runs and who joined. */
export const togetherSessions = pgTable(
  "together_sessions",
  {
    id: id(),
    buddyId: text("buddy_id")
      .notNull()
      .references(() => studyBuddies.id, { onDelete: "cascade" }),
    startedBy: text("started_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    focusMinutes: integer("focus_minutes").notNull(),
    /** ACTIVE or ENDED */
    status: text("status").notNull().default("ACTIVE"),
    startedAt: ts("started_at"),
    endedAt: text("ended_at"),
  },
  (t) => [uniqueIndex("together_one_active_idx").on(t.buddyId).where(sql`status = 'ACTIVE'`)]
);

export const togetherJoins = pgTable(
  "together_joins",
  {
    sessionId: text("session_id")
      .notNull()
      .references(() => togetherSessions.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: ts("joined_at"),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.userId] })]
);

/**
 * Class notes built from the YouTube recording of each class. One row per recording, shared by everyone who is
 * enrolled in that course: the notes come from the class itself and hold nothing personal. A student can open a row
 * only when the course is one of their own subjects (see lib/notes/access.ts).
 */
export const classNotes = pgTable(
  "class_notes",
  {
    id: id(),
    /** Nexus recording id: the natural key, so the same class is never processed twice. */
    recordingId: text("recording_id").notNull().unique(),
    courseId: text("course_id").notNull(),
    courseTitle: text("course_title").notNull(),
    term: text("term"),
    instructor: text("instructor"),
    sessionTitle: text("session_title").notNull(),
    /** YYYY-MM-DD */
    sessionDate: text("session_date"),
    youtubeUrl: text("youtube_url").notNull(),
    /** PENDING = queued, WORKING = being written, WAITING = no captions yet, READY, REVIEW = written but below the quality bar, FAILED */
    status: text("status").notNull().default("PENDING"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: text("next_attempt_at"),
    lastError: text("last_error"),
    workingSince: text("working_since"),
    /** The text of the instructor's slide deck for this class, when one has been attached. Used as the authority for spellings, figures and structure. */
    deckText: text("deck_text"),
    deckName: text("deck_name"),
    /** What was said in class, as timed lines, kept so notes can be rewritten without fetching it again. */
    transcript: jsonb("transcript").$type<{ t: number; text: string }[]>(),
    /** captions = YouTube's own captions, listened = the model listened to the recording, upload = sent by a helper */
    transcriptSource: text("transcript_source"),
    /** Text from the course's Resources section on Nexus (outline and text notes). */
    resourcesText: text("resources_text"),
    transcriptChars: integer("transcript_chars"),
    durationMin: integer("duration_min"),
    /** The written notes (see lib/notes/types.ts). */
    notes: jsonb("notes"),
    /** 0-100, and the breakdown behind it (lib/notes/quality.ts). */
    qualityScore: integer("quality_score"),
    qualityGrade: text("quality_grade"),
    quality: jsonb("quality"),
    generatedAt: text("generated_at"),
    ...timestamps,
  },
  (t) => [index("class_notes_course_idx").on(t.courseId, t.sessionDate), index("class_notes_status_idx").on(t.status, t.nextAttemptAt)]
);

/**
 * A student's own hour-by-hour plan: one row per hour they have filled in, whether they wrote it themselves or took
 * the suggestion. Private to the student.
 */
export const planHours = pgTable(
  "plan_hours",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** YYYY-MM-DD */
    date: text("date").notNull(),
    /** HH:mm, the start of the slot */
    start: text("start").notNull(),
    end: text("end").notNull(),
    subjectId: text("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    note: text("note").notNull().default(""),
    /** MINE = written by the student, SUGGESTED = taken from the suggestion */
    source: text("source").notNull().default("MINE"),
    done: boolean("done").notNull().default(false),
    /** null = not asked yet, DONE = the student said they did it, MISSED = they said they did not. Asked only after the hour has ended. */
    outcome: text("outcome"),
    ...timestamps,
  },
  (t) => [uniqueIndex("plan_hours_slot_idx").on(t.userId, t.date, t.start), index("plan_hours_user_date_idx").on(t.userId, t.date)]
);
