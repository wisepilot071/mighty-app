"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Plus, Trash2, Upload } from "lucide-react";
import { Badge, Button, Card, EmptyState, Field, IconButton, InlineError, Input, PageHeader, SectionHeader, Select } from "./ui";
import { useToast } from "./Toast";
import { Mascot } from "./dash/Mascot";
import clsx from "clsx";
import { EVENT_TYPES } from "@/lib/types";
import { formatHHMMForDisplay, formatRelativeDate, todayISO, toMinutes } from "@/lib/time";

interface EventData {
  id: string;
  date: string;
  title: string;
  startTime: string;
  endTime: string;
  eventType: string;
  location: string | null;
  confirmed: boolean;
  source?: string;
  ocrConfidence?: "HIGH" | "LOW";
}

const TYPE_LABEL: Record<string, string> = { CLASS: "Class", MEETING: "Meeting", PERSONAL: "Personal", BREAK: "Break", OTHER: "Other" };

export function CalendarClient({ confirmed, unconfirmed: initialUnconfirmed }: { confirmed: EventData[]; unconfirmed: EventData[] }) {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
  const [, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const [unconfirmed, setUnconfirmed] = useState(initialUnconfirmed);
  const [prevInitialUnconfirmed, setPrevInitialUnconfirmed] = useState(initialUnconfirmed);
  if (initialUnconfirmed !== prevInitialUnconfirmed) {
    setPrevInitialUnconfirmed(initialUnconfirmed);
    setUnconfirmed(initialUnconfirmed);
  }

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [newEvent, setNewEvent] = useState({ date: todayISO(), title: "", startTime: "09:00", endTime: "10:00", eventType: "CLASS" });
  const [adding, setAdding] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const titleError = submitted && !newEvent.title.trim() ? "Give the event a name." : null;
  const timeError = newEvent.startTime && newEvent.endTime && toMinutes(newEvent.endTime) <= toMinutes(newEvent.startTime) ? "End time must be after the start time." : null;

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append("image", file);
      const res = await fetch("/api/calendar/ocr", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "unreadable");
      if (data.events.length === 0) {
        setUploadError("No events were found in that image. Try a sharper screenshot, or add events manually below.");
      } else {
        setUnconfirmed((prev) => [...prev, ...data.events]);
        toast.success(`Found ${data.events.length} event${data.events.length === 1 ? "" : "s"}`, "Check each one before confirming.");
      }
    } catch (err) {
      setUploadError(err instanceof Error && err.message !== "unreadable" ? err.message : "Couldn't read that image. Try a clearer screenshot, or add the events manually below.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function updateField(id: string, field: keyof EventData, value: string) {
    setUnconfirmed((prev) => prev.map((e) => (e.id === id ? { ...e, [field]: value } : e)));
  }

  async function confirm(events: EventData[]) {
    try {
      const res = await fetch("/api/calendar/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events }),
      });
      if (!res.ok) throw new Error();
      toast.success(events.length === 1 ? "Event confirmed" : `${events.length} events confirmed`, "The planner will now work around them.");
      const ids = new Set(events.map((e) => e.id));
      startTransition(() => {
        setUnconfirmed((prev) => prev.filter((e) => !ids.has(e.id)));
        router.refresh();
      });
    } catch {
      toast.error("Couldn't confirm", "Nothing was saved. Try again.");
    }
  }

  async function reject(id: string) {
    const res = await fetch(`/api/calendar/events/${id}`, { method: "DELETE" });
    if (!res.ok) return toast.error("Couldn't remove that event", "Try again.");
    setUnconfirmed((prev) => prev.filter((e) => e.id !== id));
  }

  async function deleteConfirmed(id: string) {
    if (confirmDelete !== id) {
      setConfirmDelete(id);
      window.setTimeout(() => setConfirmDelete((c) => (c === id ? null : c)), 3000);
      return;
    }
    setConfirmDelete(null);
    const res = await fetch(`/api/calendar/events/${id}`, { method: "DELETE" });
    if (!res.ok) return toast.error("Couldn't delete the event", "It's still on your calendar.");
    toast.success("Event deleted");
    startTransition(() => router.refresh());
  }

  async function addManual(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!newEvent.title.trim() || timeError) return;
    setAdding(true);
    try {
      const res = await fetch("/api/calendar/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newEvent) });
      if (!res.ok) throw new Error();
      toast.success("Event added", `${newEvent.title.trim()} · ${formatRelativeDate(newEvent.date)}`);
      startTransition(() => {
        setNewEvent({ ...newEvent, title: "" });
        setSubmitted(false);
        router.refresh();
      });
    } catch {
      toast.error("Couldn't add the event", "Nothing was saved. Try again.");
    } finally {
      setAdding(false);
    }
  }

  const byDate = new Map<string, EventData[]>();
  confirmed.forEach((ev) => byDate.set(ev.date, [...(byDate.get(ev.date) ?? []), ev]));

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader title="Calendar" emoji="🗓️" description="Fixed commitments. The planner never schedules study over these." />
      <Mascot lines={["Add your classes and I will never schedule study on top of them.", "Got a screenshot of your timetable? Drop it below and I will read it.", "I always ask you to confirm before I trust a scanned event."]} />

      <div className="tile tile-lilac animate-tile p-6">
        <h2 className="text-h2">Import from a screenshot</h2>
        <p className="mt-1 text-small text-[var(--tile-fg-2)]">Upload your timetable. You&apos;ll review every event before it&apos;s used.</p>
        <label
          className={`mt-4 flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-[22px] border-2 border-dashed border-[#1a2230]/30 bg-white/40 px-4 py-6 text-center transition-all duration-200 hover:scale-[1.01] hover:border-[#1a2230]/60 hover:bg-white/60 focus-within:border-[#1a2230] ${uploading ? "pointer-events-none opacity-70" : ""}`}
        >
          <Upload size={22} className={clsx(uploading ? "animate-bob" : "animate-float")} aria-hidden />
          <span className="text-small font-medium">{uploading ? "Reading your calendar…" : "Choose a screenshot"}</span>
          <span className="text-caption text-[var(--tile-fg-2)]">PNG or JPG</span>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={handleUpload} disabled={uploading} aria-label="Upload calendar screenshot" />
        </label>
        {uploadError && <div className="mt-3"><InlineError title="Couldn't import that">{uploadError}</InlineError></div>}
      </div>

      {unconfirmed.length > 0 && (
        <section aria-live="polite">
          <SectionHeader
            title="Review detected events"
            description="Nothing is scheduled around these until you confirm."
            action={<Button size="sm" onClick={() => confirm(unconfirmed)}>Confirm all ({unconfirmed.length})</Button>}
          />
          <div className="space-y-3">
            {unconfirmed.map((ev) => (
              <Card key={ev.id} className="animate-enter space-y-3">
                {ev.ocrConfidence === "LOW" && <Badge tone="warning">Double-check this one</Badge>}
                <Field label="Title" htmlFor={`${ev.id}-t`}>
                  <Input id={`${ev.id}-t`} value={ev.title} onChange={(e) => updateField(ev.id, "title", e.target.value)} />
                </Field>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Date" htmlFor={`${ev.id}-d`}><Input id={`${ev.id}-d`} type="date" value={ev.date} onChange={(e) => updateField(ev.id, "date", e.target.value)} /></Field>
                  <Field label="Start" htmlFor={`${ev.id}-s`}><Input id={`${ev.id}-s`} type="time" value={ev.startTime} onChange={(e) => updateField(ev.id, "startTime", e.target.value)} /></Field>
                  <Field label="End" htmlFor={`${ev.id}-e`}><Input id={`${ev.id}-e`} type="time" value={ev.endTime} onChange={(e) => updateField(ev.id, "endTime", e.target.value)} /></Field>
                </div>
                <Field label="Type" htmlFor={`${ev.id}-y`}>
                  <Select id={`${ev.id}-y`} value={ev.eventType} onChange={(e) => updateField(ev.id, "eventType", e.target.value)}>
                    {EVENT_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                  </Select>
                </Field>
                <div className="flex gap-2">
                  <Button variant="ghost" className="flex-1" onClick={() => reject(ev.id)}>Remove</Button>
                  <Button className="flex-1" onClick={() => confirm([ev])}>Confirm</Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      <Card padding="lg">
        <h2 className="text-h2">Add an event</h2>
        <form onSubmit={addManual} noValidate className="mt-4 space-y-4">
          <Field label="Title" htmlFor={`${uid}-title`} required error={titleError}>
            <Input id={`${uid}-title`} value={newEvent.title} onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })} placeholder="Marketing class" aria-invalid={!!titleError} autoComplete="off" />
          </Field>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Date" htmlFor={`${uid}-date`} className="col-span-2 sm:col-span-1"><Input id={`${uid}-date`} type="date" value={newEvent.date} onChange={(e) => setNewEvent({ ...newEvent, date: e.target.value })} /></Field>
            <Field label="Starts" htmlFor={`${uid}-start`}><Input id={`${uid}-start`} type="time" value={newEvent.startTime} onChange={(e) => setNewEvent({ ...newEvent, startTime: e.target.value })} /></Field>
            <Field label="Ends" htmlFor={`${uid}-end`} error={timeError}><Input id={`${uid}-end`} type="time" value={newEvent.endTime} aria-invalid={!!timeError} onChange={(e) => setNewEvent({ ...newEvent, endTime: e.target.value })} /></Field>
          </div>
          <Field label="Type" htmlFor={`${uid}-type`}>
            <Select id={`${uid}-type`} value={newEvent.eventType} onChange={(e) => setNewEvent({ ...newEvent, eventType: e.target.value })}>
              {EVENT_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
            </Select>
          </Field>
          <Button type="submit" className="w-full" loading={adding}>{!adding && <Plus size={15} aria-hidden />}Add event</Button>
        </form>
      </Card>

      <section>
        <SectionHeader title="Upcoming" description={confirmed.some((c) => c.source === "MESA") ? "Events from Mesa are managed by Sync Mesa." : undefined} />
        {confirmed.length === 0 ? (
          <EmptyState icon={CalendarDays} title="No events yet" description="Add your classes so the planner knows when you're actually free." />
        ) : (
          <div className="space-y-5">
            {[...byDate.entries()].map(([date, events]) => (
              <div key={date}>
                <h3 className="mb-2 text-small font-medium text-fg-2">{formatRelativeDate(date)}<span className="ml-2 text-meta text-fg-3">{date}</span></h3>
                <ul className="space-y-2">
                  {events.map((ev) => (
                    <li key={ev.id} className={clsx("tile animate-tile flex items-start gap-3 px-4 py-3", ev.eventType === "CLASS" ? "tile-mint" : ev.eventType === "MEETING" ? "tile-yellow" : ev.eventType === "PERSONAL" ? "tile-pink" : "tile-lilac")}>
                      <span className="w-[8.5rem] shrink-0 pt-0.5 text-meta text-[var(--tile-fg-2)]">{formatHHMMForDisplay(ev.startTime)}–{formatHHMMForDisplay(ev.endTime)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-small font-semibold">{ev.title}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <Badge>{TYPE_LABEL[ev.eventType] ?? ev.eventType}</Badge>
                          {ev.source === "MESA" && <Badge tone="accent">Mesa</Badge>}
                          {ev.location && <span className="text-caption text-fg-3">{ev.location}</span>}
                        </div>
                      </div>
                      {ev.source !== "MESA" &&
                        (confirmDelete === ev.id ? (
                          <Button size="sm" variant="danger" onClick={() => deleteConfirmed(ev.id)}>Confirm</Button>
                        ) : (
                          <IconButton label={`Delete ${ev.title}`} icon={Trash2} tone="danger" onClick={() => deleteConfirmed(ev.id)} />
                        ))}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
