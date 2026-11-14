import { ShieldCheck } from "lucide-react";
import clsx from "clsx";
import { Badge } from "../ui";
import type { QualityReport } from "@/lib/notes/types";

const tone = (grade: string | null) => (grade === "Excellent" || grade === "Good" ? "success" : grade === "Fair" ? "warning" : "neutral");

export function QualityBadge({ score, grade }: { score: number | null; grade: string | null }) {
  if (score === null) return null;
  return (
    <Badge tone={tone(grade)}>
      <ShieldCheck size={12} aria-hidden /> {score}/100 · {grade}
    </Badge>
  );
}

const PARTS: { key: keyof QualityReport["parts"]; label: string; hint: string }[] = [
  { key: "faithfulness", label: "Accurate to the class", hint: "Figures and names match what was said" },
  { key: "coverage", label: "Covers the whole class", hint: "Start to end, nothing big missing" },
  { key: "structure", label: "Well organised", hint: "Sections, key terms, revision questions" },
  { key: "clarity", label: "Clear to read", hint: "Specific points in plain words" },
  { key: "usefulness", label: "Useful for revising", hint: "Someone who missed class could learn from it" },
];

/** How the score was reached, in plain words. Opens and closes without any script. */
export function QualityDetails({ quality, score, grade }: { quality: QualityReport; score: number; grade: string }) {
  const c = quality.checks;
  return (
    <details className="group rounded-2xl border-2 border-border bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2 text-small font-bold">
          <ShieldCheck size={16} className="text-leaf" aria-hidden /> Notes quality
        </span>
        <span className="flex items-center gap-2">
          <QualityBadge score={score} grade={grade} />
          <span className="text-caption text-fg-3 group-open:hidden">How is this scored?</span>
        </span>
      </summary>
      <div className="space-y-3 border-t-2 border-border px-4 py-4">
        <ul className="space-y-2.5">
          {PARTS.map((p) => (
            <li key={p.key}>
              <div className="flex items-baseline justify-between gap-3 text-small">
                <span className="font-semibold">{p.label}</span>
                <span className="tabular-nums text-fg-2">{quality.parts[p.key]}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-sunken" role="img" aria-label={`${p.label}: ${quality.parts[p.key]} out of 100`}>
                <div className={clsx("h-full rounded-full", quality.parts[p.key] >= 75 ? "bg-leaf" : quality.parts[p.key] >= 60 ? "bg-sun" : "bg-blush")} style={{ width: `${quality.parts[p.key]}%` }} />
              </div>
              <p className="mt-0.5 text-caption text-fg-3">{p.hint}</p>
            </li>
          ))}
        </ul>
        <p className="rounded-xl bg-sunken px-3 py-2 text-caption text-fg-2">
          Checked against the recording: {c.numbers.total ? `${c.numbers.found} of ${c.numbers.total} figures` : "no figures to check"}, {c.names.total ? `${c.names.found} of ${c.names.total} names` : "no names to check"}, and {c.coverage.covered} of {c.coverage.total} stretches of the class are covered. A second reviewer then read the notes against the full class.
        </p>
        {grade === "Fair" && <p className="text-caption font-semibold text-warning">These notes are usable, but double-check anything important against the recording.</p>}
      </div>
    </details>
  );
}
