"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Coffee, Plus, SlidersHorizontal, Sparkles, Sun, Trash2 } from "lucide-react";
import { Mascot } from "./dash/Mascot";
import { AmbienceSwitch } from "./scene/Ambience";
import { Button, Card, Field, IconButton, Input, PageHeader } from "./ui";
import { useToast } from "./Toast";
import { ProfilePhoto } from "./ProfilePhoto";
import { PrioritiesCard, type PrioritySubject } from "./settings/PrioritiesCard";
import { ConnectionCard, type ConnectionInfo } from "./settings/ConnectionCard";
import { VisibilityCard } from "./settings/VisibilityCard";
import { PhoneCalendarCard } from "./settings/PhoneCalendarCard";
import { RecoveryCard } from "./settings/RecoveryCard";
import { toMinutes } from "@/lib/time";
import type { ProtectedBreak } from "@/lib/types";

interface UserSettings {
  earliestStudyStart: string;
  dailyEndTime: string;
  protectedBreaks: ProtectedBreak[];
  bufferPercent: number;
  minBlockMinutes: number;
  maxBlockMinutes: number;
  maxDailySubjects: number;
  weeklyTargetMinutes: number;
}

export function SettingsClient({ initial, profile, subjects, connection, showInDirectory, hasRecoveryCode }: { initial: UserSettings; profile: { slug: string; name: string; avatar: string | null }; subjects: PrioritySubject[]; connection: ConnectionInfo; showInDirectory: boolean; hasRecoveryCode: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
  const [, startTransition] = useTransition();
  const [saved, setSaved] = useState(initial);
  const [settings, setSettings] = useState(initial);
  const [saving, setSaving] = useState(false);

  const dirty = useMemo(() => JSON.stringify(settings) !== JSON.stringify(saved), [settings, saved]);

  const errors = {
    window: toMinutes(settings.dailyEndTime) <= toMinutes(settings.earliestStudyStart) ? "The day must end after it starts." : null,
    blocks: settings.maxBlockMinutes < settings.minBlockMinutes ? "Max block can't be shorter than min block." : null,
    breaks: settings.protectedBreaks.map((b) => (toMinutes(b.end) <= toMinutes(b.start) ? "Break must end after it starts." : null)),
  };
  const hasError = !!errors.window || !!errors.blocks || errors.breaks.some(Boolean);

  function set<K extends keyof UserSettings>(key: K, value: UserSettings[K]) {
    setSettings((s) => ({ ...s, [key]: value }));
  }
  function updateBreak(i: number, field: keyof ProtectedBreak, value: string) {
    const next = [...settings.protectedBreaks];
    next[i] = { ...next[i], [field]: value };
    set("protectedBreaks", next);
  }

  async function save() {
    if (hasError) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) });
      if (!res.ok) throw new Error();
      toast.success("Settings saved", "Your next plan will use these.");
      startTransition(() => {
        setSaved(settings);
        router.refresh();
      });
    } catch {
      toast.error("Couldn't save settings", "Nothing was changed. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Settings" emoji="⚙️" description="The planner follows these rules exactly. It never works around them." />

      <Mascot lines={["These are my rules. I follow them exactly.", "Tip: a 15% buffer keeps the day from feeling packed.", "Pick your focus subjects below. I schedule them first, every day."]} />

      <ProfilePhoto slug={profile.slug} name={profile.name} avatar={profile.avatar} />

      <PrioritiesCard subjects={subjects} />

      <VisibilityCard initial={showInDirectory} />

      <PhoneCalendarCard />

      <RecoveryCard hasCode={hasRecoveryCode} />

      <ConnectionCard info={connection} />

      <Card padding="lg">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-full bg-[var(--tile-lilac)] text-[var(--tile-fg)]"><Sparkles size={18} aria-hidden /></span><div><h2 className="text-h2">Room ambience</h2><p className="text-small text-fg-2">Drifting dust, fireflies, rain and light. Turn it off for a perfectly still room.</p></div></div>
          <AmbienceSwitch />
        </div>
      </Card>

      <Card padding="lg">
        <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-full bg-[var(--tile-yellow)] text-[var(--tile-fg)]"><Sun size={18} aria-hidden /></span><div><h2 className="text-h2">Study window</h2><p className="text-small text-fg-2">Nothing is ever scheduled outside this window.</p></div></div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Earliest start" htmlFor={`${uid}-start`}>
            <Input id={`${uid}-start`} type="time" value={settings.earliestStudyStart} onChange={(e) => set("earliestStudyStart", e.target.value)} />
          </Field>
          <Field label="Day ends at" htmlFor={`${uid}-end`} error={errors.window}>
            <Input id={`${uid}-end`} type="time" value={settings.dailyEndTime} aria-invalid={!!errors.window} onChange={(e) => set("dailyEndTime", e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card padding="lg">
        <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-full bg-[var(--tile-pink)] text-[var(--tile-fg)]"><Coffee size={18} aria-hidden /></span><div><h2 className="text-h2">Protected breaks</h2><p className="text-small text-fg-2">Time that stays yours. Study is never placed here.</p></div></div>
        <div className="mt-4 space-y-4">
          {settings.protectedBreaks.length === 0 && <p className="text-small text-fg-3">No breaks set. Consider protecting dinner or a walk.</p>}
          {settings.protectedBreaks.map((b, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto] items-start gap-2 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
              <Field label="Name" htmlFor={`${uid}-bn-${i}`} className="col-span-2 sm:col-span-1">
                <Input id={`${uid}-bn-${i}`} value={b.label} onChange={(e) => updateBreak(i, "label", e.target.value)} />
              </Field>
              <Field label="From" htmlFor={`${uid}-bs-${i}`}><Input id={`${uid}-bs-${i}`} type="time" value={b.start} onChange={(e) => updateBreak(i, "start", e.target.value)} /></Field>
              <Field label="To" htmlFor={`${uid}-be-${i}`} error={errors.breaks[i]}>
                <Input id={`${uid}-be-${i}`} type="time" value={b.end} aria-invalid={!!errors.breaks[i]} onChange={(e) => updateBreak(i, "end", e.target.value)} />
              </Field>
              <IconButton label={`Remove ${b.label || "break"}`} icon={Trash2} tone="danger" className="mt-6" onClick={() => set("protectedBreaks", settings.protectedBreaks.filter((_, j) => j !== i))} />
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={() => set("protectedBreaks", [...settings.protectedBreaks, { label: "Break", start: "13:00", end: "13:30" }])}>
            <Plus size={14} aria-hidden />Add break
          </Button>
        </div>
      </Card>

      <Card padding="lg">
        <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-full bg-[var(--tile-lilac)] text-[var(--tile-fg)]"><SlidersHorizontal size={18} aria-hidden /></span><h2 className="text-h2">Planning</h2></div>
        <div className="mt-4 space-y-5">
          <Field label={`Buffer: ${settings.bufferPercent}%`} htmlFor={`${uid}-buffer`} hint="Free time held back each day for the unexpected, so the plan never fills every minute.">
            <input id={`${uid}-buffer`} type="range" min={0} max={40} step={5} value={settings.bufferPercent} onChange={(e) => set("bufferPercent", Number(e.target.value))} className="h-11 w-full accent-[var(--accent)] md:h-8" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Shortest block (min)" htmlFor={`${uid}-min`}><Input id={`${uid}-min`} type="number" inputMode="numeric" value={settings.minBlockMinutes} onChange={(e) => set("minBlockMinutes", Number(e.target.value))} /></Field>
            <Field label="Longest block (min)" htmlFor={`${uid}-max`} error={errors.blocks}><Input id={`${uid}-max`} type="number" inputMode="numeric" value={settings.maxBlockMinutes} aria-invalid={!!errors.blocks} onChange={(e) => set("maxBlockMinutes", Number(e.target.value))} /></Field>
            <Field label="Max subjects per day" htmlFor={`${uid}-subj`} hint="Keeps days focused instead of scattered."><Input id={`${uid}-subj`} type="number" inputMode="numeric" min={1} value={settings.maxDailySubjects} onChange={(e) => set("maxDailySubjects", Number(e.target.value))} /></Field>
            <Field label="Weekly target (hours)" htmlFor={`${uid}-target`}><Input id={`${uid}-target`} type="number" inputMode="numeric" min={1} value={Math.round(settings.weeklyTargetMinutes / 60)} onChange={(e) => set("weeklyTargetMinutes", Number(e.target.value) * 60)} /></Field>
          </div>
        </div>
      </Card>

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 md:bottom-4">
        <Card padding="sm" className="flex items-center justify-between gap-3 shadow-2">
          <p className="pl-1 text-small text-fg-2">{hasError ? "Fix the highlighted fields to save." : dirty ? "You have unsaved changes." : "All changes saved."}</p>
          <Button onClick={save} loading={saving} disabled={!dirty || hasError}>Save changes</Button>
        </Card>
      </div>
    </div>
  );
}
