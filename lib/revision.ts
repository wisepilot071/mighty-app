import { and, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { ownedTopic } from "./access";
import { nextRevisionDate, suggestActiveRecallPrompt } from "./spaced-repetition";
import { todayISO } from "./time";
import { TASK_TYPE_DEFAULT_MINUTES, type Priority } from "./types";

function priorityForConfidence(confidence: number): Priority {
  if (confidence <= 2) return "P1";
  if (confidence === 3) return "P2";
  return "P3";
}

/**
 * Records what was learned, updates the topic's mastery state, and schedules
 * the next spaced-repetition review as a real, actionable follow-up task —
 * so revision never degrades into a vague "reread chapter 3" reminder.
 */
export async function recordLearningAndScheduleRevision(params: {
  userId: string;
  topicId: string;
  taskId?: string | null;
  whatLearned?: string | null;
  confidence: number;
  recallResult?: "YES" | "SOMEWHAT" | "NO" | null;
}) {
  const { userId, topicId, taskId, whatLearned, confidence, recallResult } = params;
  const today = todayISO();

  // throws a 404 unless the topic belongs to this student
  const topic = await ownedTopic(userId, topicId);

  await db.insert(schema.learningLogs).values({
    userId,
    topicId,
    taskId: taskId ?? null,
    whatLearned: whatLearned ?? null,
    confidence,
    recallResult: recallResult ?? null,
    date: today,
  });

  const reviewCount = topic.reviewCount + 1;
  const { date: reviewDate, intervalDays } = nextRevisionDate(today, confidence, reviewCount);

  await db
    .update(schema.topics)
    .set({
      confidence,
      status: topic.status === "NOT_STARTED" ? "IN_PROGRESS" : topic.status,
      firstStudied: topic.firstStudied ?? today,
      lastStudied: today,
      nextReview: reviewDate,
      reviewCount,
      intervalDays,
      weakNotes: confidence <= 2 ? whatLearned ?? topic.weakNotes : topic.weakNotes,
      strongNotes: confidence >= 4 ? whatLearned ?? topic.strongNotes : topic.strongNotes,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(schema.topics.id, topicId));

  await db.insert(schema.revisionItems).values({
    userId,
    topicId,
    reviewDate,
    intervalDays,
    confidence,
    status: "PENDING",
  });

  const [subject] = await db.select().from(schema.subjects).where(and(eq(schema.subjects.id, topic.subjectId), eq(schema.subjects.userId, userId))).limit(1);

  await db.insert(schema.tasks).values({
    userId,
    subjectId: topic.subjectId,
    topicId,
    title: suggestActiveRecallPrompt(topic.name),
    taskType: "REVISION",
    priority: priorityForConfidence(confidence),
    estimatedMinutes: TASK_TYPE_DEFAULT_MINUTES.REVISION,
    deadline: reviewDate,
    status: "NOT_STARTED",
    source: "REVISION_QUEUE",
  });

  return { reviewDate, intervalDays, subjectName: subject?.name ?? null };
}
