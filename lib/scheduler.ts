import { PRIORITY_WEIGHT, type Priority } from "./types";
import { toMinutes, toHHMM, subtractIntervals, type Interval, daysBetween } from "./time";

export interface ProtectedBreakInput {
  label: string;
  start: string;
  end: string;
}

export interface FixedEventInput {
  title: string;
  startTime: string;
  endTime: string;
}

export interface FreeBlock {
  start: string;
  end: string;
  minutes: number;
}

export interface CapacityInput {
  earliestStudyStart: string; // HH:mm
  dailyEndTime: string; // HH:mm
  protectedBreaks: ProtectedBreakInput[];
  events: FixedEventInput[]; // confirmed fixed commitments for the day
  bufferPercent: number;
  now?: string; // if given, window starts at max(earliestStudyStart, now) — for recalculation
}

export interface CapacityResult {
  windowStart: string;
  windowEnd: string;
  totalWindowMinutes: number;
  busyMinutes: number;
  breakMinutes: number;
  availableMinutes: number; // free of fixed events + breaks
  bufferMinutes: number;
  usableMinutes: number; // available minutes minus reserved buffer — what the scheduler may fill
  freeBlocks: FreeBlock[]; // raw free blocks (before buffer trim)
  studyBlocks: FreeBlock[]; // free blocks after trimming buffer off the tail
}

export function computeCapacity(input: CapacityInput): CapacityResult {
  const windowStartRaw = toMinutes(input.earliestStudyStart);
  const windowEndRaw = toMinutes(input.dailyEndTime);
  const nowMins = input.now ? toMinutes(input.now) : windowStartRaw;
  const windowStart = Math.max(windowStartRaw, Math.min(nowMins, windowEndRaw));
  const windowEnd = windowEndRaw;

  const busy: Interval[] = [
    ...input.events.map((e) => ({ start: toMinutes(e.startTime), end: toMinutes(e.endTime) })),
    ...input.protectedBreaks.map((b) => ({ start: toMinutes(b.start), end: toMinutes(b.end) })),
  ];

  const freeIntervals = windowEnd > windowStart ? subtractIntervals({ start: windowStart, end: windowEnd }, busy) : [];

  const freeBlocks: FreeBlock[] = freeIntervals.map((f) => ({
    start: toHHMM(f.start),
    end: toHHMM(f.end),
    minutes: f.end - f.start,
  }));

  const availableMinutes = freeBlocks.reduce((s, b) => s + b.minutes, 0);
  const totalWindowMinutes = Math.max(0, windowEnd - windowStart);
  const eventMinutes = input.events.reduce((s, e) => {
    const st = Math.max(toMinutes(e.startTime), windowStart);
    const en = Math.min(toMinutes(e.endTime), windowEnd);
    return s + Math.max(0, en - st);
  }, 0);
  const breakMinutes = input.protectedBreaks.reduce((s, b) => {
    const st = Math.max(toMinutes(b.start), windowStart);
    const en = Math.min(toMinutes(b.end), windowEnd);
    return s + Math.max(0, en - st);
  }, 0);

  const bufferMinutes = Math.round(availableMinutes * (Math.max(0, Math.min(90, input.bufferPercent)) / 100));

  // Trim buffer off the tail of the LAST free block (walking backward through
  // the day) so the reserved time lands at the very end of the study window,
  // rather than being carved out of whichever block happens to come first.
  let remainingBuffer = bufferMinutes;
  const reversedStudyBlocks: FreeBlock[] = [];
  for (let i = freeBlocks.length - 1; i >= 0; i--) {
    const block = freeBlocks[i];
    if (remainingBuffer <= 0) {
      reversedStudyBlocks.push({ ...block });
      continue;
    }
    if (block.minutes <= remainingBuffer) {
      remainingBuffer -= block.minutes;
      continue; // whole block consumed by buffer
    }
    const trimmedMinutes = block.minutes - remainingBuffer;
    const trimmedEnd = toMinutes(block.start) + trimmedMinutes;
    reversedStudyBlocks.push({ start: block.start, end: toHHMM(trimmedEnd), minutes: trimmedMinutes });
    remainingBuffer = 0;
  }
  const studyBlocks = reversedStudyBlocks.reverse();

  const usableMinutes = studyBlocks.reduce((s, b) => s + b.minutes, 0);

  return {
    windowStart: toHHMM(windowStart),
    windowEnd: toHHMM(windowEnd),
    totalWindowMinutes,
    busyMinutes: eventMinutes,
    breakMinutes,
    availableMinutes,
    bufferMinutes,
    usableMinutes,
    freeBlocks,
    studyBlocks,
  };
}

export interface CandidateTask {
  id: string;
  title: string;
  subjectId: string | null;
  subjectName: string | null;
  subjectColor: string | null;
  /** How much the student wants this subject focused on: P0 = focus subject, P1 = needs extra work. */
  subjectPriority: Priority | null;
  taskType: string;
  priority: Priority;
  estimatedMinutes: number;
  deadline: string | null; // ISO date
  topicConfidence: number | null;
  isRevisionDue: boolean;
  wasMoved: boolean;
}

export interface ScheduledBlock {
  taskId: string;
  title: string;
  subjectId: string | null;
  subjectName: string | null;
  subjectColor: string | null;
  taskType: string;
  priority: Priority;
  start: string;
  end: string;
  minutes: number;
  isContinuation: boolean;
  reason: string[];
}

export interface OverflowTask {
  taskId: string;
  title: string;
  subjectName: string | null;
  priority: Priority;
  remainingMinutes: number;
  classification: "DO_TODAY" | "MOVE" | "DEFER" | "OPTIONAL";
}

export interface PlanResult {
  capacity: CapacityResult;
  scheduled: ScheduledBlock[];
  overflow: OverflowTask[];
  warnings: string[];
  requiredMinutes: number;
  distinctSubjects: number;
}

/**
 * A subject-level preference on top of each task's own priority. A focus subject (P0) outranks ordinary
 * work but not something that is due today or overdue (+500); a subject that needs extra work (P1) is nudged up.
 */
const SUBJECT_FOCUS_BONUS: Record<Priority, number> = { P0: 450, P1: 180, P2: 0, P3: -60 };

export function scoreTask(task: CandidateTask, todayISODate: string): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = PRIORITY_WEIGHT[task.priority];
  reasons.push(`priority ${task.priority}`);

  const focus = task.subjectPriority ? SUBJECT_FOCUS_BONUS[task.subjectPriority] : 0;
  if (focus !== 0) {
    score += focus;
    if (task.subjectPriority === "P0") reasons.push("focus subject");
    else if (task.subjectPriority === "P1") reasons.push("needs extra work");
  }

  if (task.deadline) {
    const days = daysBetween(todayISODate, task.deadline);
    if (days <= 0) {
      score += 500;
      reasons.push(days === 0 ? "due today" : "overdue");
    } else if (days === 1) {
      score += 300;
      reasons.push("due tomorrow");
    } else if (days <= 3) {
      score += 150;
      reasons.push(`due in ${days} days`);
    } else if (days <= 7) {
      score += 50;
      reasons.push(`due in ${days} days`);
    }
  }

  if (task.topicConfidence != null) {
    const bonus = (6 - task.topicConfidence) * 8;
    score += bonus;
    if (task.topicConfidence <= 2) reasons.push(`you rated this ${task.topicConfidence}/5, so a little more practice helps`);
  }

  if (task.isRevisionDue) {
    score += 80;
    reasons.push("revision is due");
  }

  if (task.wasMoved) {
    score += 40;
    reasons.push("carried over from an earlier day");
  }

  return { score, reasons };
}

export interface GenerateOptions {
  capacity: CapacityResult;
  tasks: CandidateTask[];
  todayISODate: string;
  maxDailySubjects: number;
  minBlockMinutes: number;
  maxBlockMinutes: number;
  mode?: "BALANCED" | "DEADLINE" | "MEMORY";
}

export function generateDailyPlan(opts: GenerateOptions): PlanResult {
  const { capacity, tasks, todayISODate, maxDailySubjects, minBlockMinutes, maxBlockMinutes } = opts;
  const mode = opts.mode ?? "BALANCED";

  type Queued = CandidateTask & { remaining: number; score: number; reasons: string[] };

  const queue: Queued[] = tasks.map((t) => {
    const { score, reasons } = scoreTask(t, todayISODate);
    let adjusted = score;
    if (mode === "DEADLINE" && t.deadline) adjusted += 120;
    if (mode === "MEMORY" && (t.isRevisionDue || t.taskType === "REVISION")) adjusted += 150;
    return { ...t, remaining: t.estimatedMinutes, score: adjusted, reasons };
  });
  queue.sort((a, b) => b.score - a.score);

  const requiredMinutes = tasks.reduce((s, t) => s + t.estimatedMinutes, 0);

  const usedSubjects = new Set<string>();
  const scheduled: ScheduledBlock[] = [];

  for (const block of capacity.studyBlocks) {
    let cursor = toMinutes(block.start);
    const blockEnd = toMinutes(block.end);

    while (cursor < blockEnd) {
      const remainingInBlock = blockEnd - cursor;
      if (remainingInBlock < minBlockMinutes) break;

      const candidateIdx = queue.findIndex((q) => {
        if (q.remaining <= 0) return false;
        if (q.subjectId && !usedSubjects.has(q.subjectId) && usedSubjects.size >= maxDailySubjects && q.priority !== "P0" && q.subjectPriority !== "P0") {
          return false;
        }
        return true;
      });
      if (candidateIdx === -1) break;

      const task = queue[candidateIdx];
      const isContinuation = task.remaining < task.estimatedMinutes;
      const chunk = Math.max(minBlockMinutes, Math.min(task.remaining, maxBlockMinutes, remainingInBlock));
      const actualChunk = Math.min(chunk, remainingInBlock, task.remaining);
      if (actualChunk < Math.min(minBlockMinutes, task.remaining)) {
        // doesn't meaningfully fit here; try a different task next loop by
        // temporarily deprioritizing this one for this block
        const removed = queue.splice(candidateIdx, 1)[0];
        queue.push(removed);
        if (queue.every((q) => q.remaining <= 0)) break;
        continue;
      }

      scheduled.push({
        taskId: task.id,
        title: task.title,
        subjectId: task.subjectId,
        subjectName: task.subjectName,
        subjectColor: task.subjectColor,
        taskType: task.taskType,
        priority: task.priority,
        start: toHHMM(cursor),
        end: toHHMM(cursor + actualChunk),
        minutes: actualChunk,
        isContinuation,
        reason: task.reasons,
      });

      if (task.subjectId) usedSubjects.add(task.subjectId);
      task.remaining -= actualChunk;
      cursor += actualChunk;
    }
  }

  const overflow: OverflowTask[] = queue
    .filter((q) => q.remaining > 0)
    .map((q) => {
      const days = q.deadline ? daysBetween(todayISODate, q.deadline) : null;
      let classification: OverflowTask["classification"] = "MOVE";
      if (q.priority === "P0" || (days != null && days <= 0)) classification = "DO_TODAY";
      else if (q.priority === "P3" && !q.deadline) classification = "OPTIONAL";
      else if (q.priority === "P3") classification = "DEFER";
      return {
        taskId: q.id,
        title: q.title,
        subjectName: q.subjectName,
        priority: q.priority,
        remainingMinutes: q.remaining,
        classification,
      };
    });

  const warnings: string[] = [];
  if (requiredMinutes > capacity.usableMinutes) {
    warnings.push(
      `Your workload is larger than your available time today — exceeds capacity by ${requiredMinutes - capacity.usableMinutes} minutes.`
    );
  }
  if (capacity.usableMinutes <= 0) {
    warnings.push("There's no realistic study window right now.");
  }

  return {
    capacity,
    scheduled,
    overflow,
    warnings,
    requiredMinutes,
    distinctSubjects: usedSubjects.size,
  };
}

export function pickNow(params: {
  tasks: CandidateTask[];
  minutesAvailable: number;
  todayISODate: string;
}): { task: CandidateTask; reasons: string[]; suggestedMinutes: number } | null {
  if (params.minutesAvailable <= 0 || params.tasks.length === 0) return null;
  const scored = params.tasks
    .map((t) => ({ t, ...scoreTask(t, params.todayISODate) }))
    .sort((a, b) => b.score - a.score);

  const best = scored.find((s) => s.t.estimatedMinutes <= params.minutesAvailable) ?? scored[0];
  if (!best) return null;
  const suggestedMinutes = Math.min(best.t.estimatedMinutes, params.minutesAvailable);
  return { task: best.t, reasons: best.reasons, suggestedMinutes };
}

/**
 * Lays out tasks into the study blocks in a fixed, caller-supplied order —
 * used after the user manually drags/reorders their accepted plan, where we
 * want to preserve their ordering rather than re-score and re-rank tasks.
 */
export function layoutInFixedOrder(params: {
  capacity: CapacityResult;
  tasksInOrder: { id: string; minutes: number }[];
  minBlockMinutes: number;
  maxBlockMinutes: number;
}): { start: string; end: string; taskId: string; minutes: number }[] {
  const { capacity, tasksInOrder, minBlockMinutes, maxBlockMinutes } = params;
  const remaining = tasksInOrder.map((t) => ({ ...t, left: t.minutes }));
  const result: { start: string; end: string; taskId: string; minutes: number }[] = [];
  let taskIdx = 0;

  for (const block of capacity.studyBlocks) {
    let cursor = toMinutes(block.start);
    const blockEnd = toMinutes(block.end);

    while (cursor < blockEnd && taskIdx < remaining.length) {
      const remainingInBlock = blockEnd - cursor;
      if (remainingInBlock < minBlockMinutes) break;

      const t = remaining[taskIdx];
      const chunk = Math.max(Math.min(minBlockMinutes, t.left), Math.min(t.left, maxBlockMinutes, remainingInBlock));
      const actualChunk = Math.min(chunk, remainingInBlock, t.left);
      if (actualChunk <= 0) {
        taskIdx++;
        continue;
      }

      result.push({ taskId: t.id, start: toHHMM(cursor), end: toHHMM(cursor + actualChunk), minutes: actualChunk });
      t.left -= actualChunk;
      cursor += actualChunk;
      if (t.left <= 0) taskIdx++;
    }
  }

  return result;
}
