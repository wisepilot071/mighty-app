"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import clsx from "clsx";
import { Badge, Button, Field, Segmented, Textarea } from "./ui";
import { useToast } from "./Toast";
import { formatRelativeDate } from "@/lib/time";

export interface TopicData {
  id: string;
  name: string;
  status: string;
  confidence: number | null;
  nextReview: string | null;
  lastStudied: string | null;
}

type Status = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
const STATUS_LABEL: Record<Status, string> = { NOT_STARTED: "Not started", IN_PROGRESS: "In progress", COMPLETED: "Done" };
const STATUS_TONE: Record<Status, "neutral" | "warning" | "success"> = { NOT_STARTED: "neutral", IN_PROGRESS: "warning", COMPLETED: "success" };
const CONFIDENCE_LABEL = ["", "Lost", "Shaky", "Okay", "Solid", "Could teach it"];

export function TopicRow({ topic }: { topic: TopicData }) {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [whatLearned, setWhatLearned] = useState("");
  const [confidence, setConfidence] = useState<number | null>(topic.confidence);
  const [saving, setSaving] = useState(false);

  async function setStatus(next: Status) {
    try {
      const res = await fetch(`/api/topics/${topic.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }) });
      if (!res.ok) throw new Error();
      toast.success(`Marked ${STATUS_LABEL[next].toLowerCase()}`, topic.name);
      startTransition(() => router.refresh());
    } catch {
      toast.error("Couldn't update the status", "Try again.");
    }
  }

  async function saveLog() {
    if (confidence == null) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/topics/${topic.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confidence, whatLearned: whatLearned || null }) });
      if (!res.ok) throw new Error();
      const data = await res.json();
      toast.success("Saved. Review scheduled", data.reviewDate ? `Next review ${formatRelativeDate(data.reviewDate).toLowerCase()}.` : undefined);
      startTransition(() => {
        setOpen(false);
        setWhatLearned("");
        router.refresh();
      });
    } catch {
      toast.error("Couldn't save", "Nothing was changed. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const status = topic.status as Status;

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface transition-colors duration-150 hover:border-border-strong">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={`${uid}-panel`}
        className="flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-card)] px-4 py-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-small font-medium text-fg">{topic.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-2 text-caption text-fg-3">
            <Badge tone={STATUS_TONE[status] ?? "neutral"}>{STATUS_LABEL[status] ?? status}</Badge>
            {topic.confidence != null && <span>Confidence {topic.confidence}/5 · {CONFIDENCE_LABEL[topic.confidence]}</span>}
            {topic.nextReview && <span>Review {formatRelativeDate(topic.nextReview).toLowerCase()}</span>}
          </span>
        </span>
        <ChevronDown size={16} className={clsx("shrink-0 text-fg-3 transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>

      {open && (
        <div id={`${uid}-panel`} className="animate-enter space-y-4 border-t border-border px-4 pb-4 pt-4">
          <div>
            <p className="mb-1.5 text-small font-medium">Status</p>
            <Segmented
              label="Topic status"
              value={status}
              onChange={setStatus}
              options={(Object.keys(STATUS_LABEL) as Status[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
            />
          </div>
          <Field label="What do you know about this now?" htmlFor={`${uid}-learned`} optional>
            <Textarea id={`${uid}-learned`} rows={2} value={whatLearned} onChange={(e) => setWhatLearned(e.target.value)} placeholder="In your own words" />
          </Field>
          <div>
            <p id={`${uid}-conf`} className="mb-1.5 text-small font-medium">How confident are you?</p>
            <div role="radiogroup" aria-labelledby={`${uid}-conf`} className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={confidence === n}
                  aria-label={`${n} of 5, ${CONFIDENCE_LABEL[n]}`}
                  onClick={() => setConfidence(n)}
                  className={clsx(
                    "min-h-11 rounded-[var(--radius-control)] border text-small font-medium transition-colors duration-150 md:min-h-10",
                    confidence === n ? "border-accent bg-accent text-on-accent" : "border-border-strong hover:bg-sunken"
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-caption text-fg-3"><span>Lost</span><span>Could teach it</span></div>
          </div>
          <Button onClick={saveLog} loading={saving} disabled={confidence == null} className="w-full sm:w-auto">
            Save and schedule review
          </Button>
        </div>
      )}
    </div>
  );
}
