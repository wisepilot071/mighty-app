export const PRIORITIES = ["P0", "P1", "P2", "P3"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_LABEL: Record<Priority, string> = {
  P0: "Critical",
  P1: "High",
  P2: "Normal",
  P3: "Maintenance",
};

export const PRIORITY_WEIGHT: Record<Priority, number> = {
  P0: 1000,
  P1: 200,
  P2: 40,
  P3: 10,
};

export const TASK_TYPES = [
  "DEEP_WORK",
  "REVISION",
  "PRACTICE",
  "QUICK_RECALL",
  "FLASH_REVIEW",
  "SPEAKING",
  "READING",
  "PROJECT",
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  DEEP_WORK: "Deep work",
  REVISION: "Revision",
  PRACTICE: "Practice",
  QUICK_RECALL: "Quick recall",
  FLASH_REVIEW: "Flash review",
  SPEAKING: "Speaking / pitch",
  READING: "Reading",
  PROJECT: "Project",
};

// default block length in minutes, per section 6
export const TASK_TYPE_DEFAULT_MINUTES: Record<TaskType, number> = {
  DEEP_WORK: 50,
  REVISION: 35,
  PRACTICE: 40,
  QUICK_RECALL: 15,
  FLASH_REVIEW: 12,
  SPEAKING: 20,
  READING: 30,
  PROJECT: 50,
};

export const TASK_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "SKIPPED",
  "MOVED",
  "BLOCKED",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const EVENT_TYPES = ["CLASS", "MEETING", "PERSONAL", "BREAK", "OTHER"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const MISSED_REASONS = [
  "Ran out of time",
  "Too difficult",
  "Low energy",
  "Unexpected event",
  "Task took longer",
  "Didn't feel like doing it",
  "Other",
] as const;

export const ENERGY_LEVELS = ["LOW", "NORMAL", "HIGH"] as const;
export type EnergyLevel = (typeof ENERGY_LEVELS)[number];

export const PLAN_MODES = ["BALANCED", "DEADLINE", "MEMORY"] as const;
export type PlanMode = (typeof PLAN_MODES)[number];

export interface ProtectedBreak {
  label: string;
  start: string; // HH:mm
  end: string; // HH:mm
}
