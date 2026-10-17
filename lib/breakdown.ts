import type { TaskType } from "./types";

export interface BreakdownStep {
  title: string;
  estimatedMinutes: number;
  taskType: TaskType;
}

const PLAN: { label: string; pct: number; type: TaskType }[] = [
  { label: "Review concepts", pct: 0.23, type: "REVISION" },
  { label: "Review formulas / key facts", pct: 0.15, type: "FLASH_REVIEW" },
  { label: "Solve practice problems", pct: 0.35, type: "PRACTICE" },
  { label: "Review mistakes", pct: 0.15, type: "REVISION" },
  { label: "Active recall — explain without notes", pct: 0.12, type: "QUICK_RECALL" },
];

/** A single sitting under ~45 minutes doesn't need to be split further. */
export function shouldSuggestBreakdown(estimatedMinutes: number): boolean {
  return estimatedMinutes > 45;
}

export function suggestBreakdown(subject: string, estimatedMinutes: number): BreakdownStep[] {
  return PLAN.map((p) => ({
    title: `${subject}: ${p.label}`,
    estimatedMinutes: Math.max(10, Math.round((p.pct * estimatedMinutes) / 5) * 5),
    taskType: p.type,
  }));
}
