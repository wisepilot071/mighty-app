import { addDaysISO } from "./time";

const BASE_INTERVAL_DAYS: Record<number, number> = {
  1: 1,
  2: 2,
  3: 4,
  4: 10,
  5: 21,
};

/**
 * Confidence 1-2 topics stay on a short, fixed leash regardless of history —
 * they need to be seen again soon no matter how many times they've been reviewed.
 * Confidence 4-5 topics earn longer gaps the more times mastery holds, capped at 30 days.
 */
export function nextRevisionIntervalDays(confidence: number, reviewCount: number): number {
  const base = BASE_INTERVAL_DAYS[confidence] ?? BASE_INTERVAL_DAYS[3];
  if (confidence < 4) return base;
  const growth = Math.min(1 + reviewCount * 0.4, 2.2);
  return Math.min(30, Math.round(base * growth));
}

export function nextRevisionDate(fromISO: string, confidence: number, reviewCount: number): { date: string; intervalDays: number } {
  const intervalDays = nextRevisionIntervalDays(confidence, reviewCount);
  return { date: addDaysISO(fromISO, intervalDays), intervalDays };
}

export const ACTIVE_RECALL_PROMPTS: Record<string, string[]> = {
  DEFAULT: [
    "Without looking at notes, explain this in 60 seconds.",
    "Solve one problem on this topic from memory.",
    "Teach this concept out loud in your own words.",
    "Answer 3 questions on this without notes.",
    "Compare this to a related concept — what's different?",
  ],
};

export function suggestActiveRecallPrompt(topicName: string): string {
  const prompts = ACTIVE_RECALL_PROMPTS.DEFAULT;
  const prompt = prompts[Math.floor(Math.random() * prompts.length)];
  return prompt.replace("this", `"${topicName}"`);
}
