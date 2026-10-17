"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, CalendarHeart, Check, ChevronLeft, ChevronRight, CircleDot } from "lucide-react";
import clsx from "clsx";
import { IconButton } from "../ui";
import { formatHHMMForDisplay, formatMinutes, formatRelativeDate } from "@/lib/time";
import type { DayAgenda } from "@/lib/dashboard";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const HEAD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function MonthCalendar({ agenda, today }: { agenda: Record<string, DayAgenda>; today: string }) {
  const [cursor, setCursor] = useState(() => {
    const [y, m] = today.split("-").map(Number);
    return { y, m: m - 1 };
  });
  const [selected, setSelected] = useState(today);

  const first = new Date(cursor.y, cursor.m, 1);
  const lead = (first.getDay() + 6) % 7; // Monday-first
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(cursor.y, cursor.m, 1 - lead + i);
    return { date: iso(d), day: d.getDate(), inMonth: d.getMonth() === cursor.m };
  });

  const move = (delta: number) => setCursor(({ y, m }) => {
    const d = new Date(y, m + delta, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  const day = agenda[selected];

  return (
    <div className="rounded-[var(--radius-tile)] border border-border bg-surface p-4 shadow-1 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-h2" style={{ fontFamily: "var(--font-display)" }}>{MONTHS[cursor.m]} {cursor.y}</h3>
        <div className="flex">
          <IconButton label="Previous month" icon={ChevronLeft} onClick={() => move(-1)} />
          <IconButton label="Next month" icon={ChevronRight} onClick={() => move(1)} />
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center" role="grid" aria-label={`${MONTHS[cursor.m]} ${cursor.y}`}>
        {HEAD.map((h) => <span key={h} role="columnheader" className="pb-1 text-caption font-medium text-fg-3">{h}</span>)}
        {cells.map((c) => {
          const a = agenda[c.date];
          const isToday = c.date === today;
          const isSel = c.date === selected;
          const studied = (a?.studyMinutes ?? 0) > 0;
          const hasEvents = (a?.events.length ?? 0) > 0;
          const hasTasks = (a?.tasks.length ?? 0) > 0;
          return (
            <div key={c.date} role="gridcell" className="flex justify-center">
              <button
                onClick={() => setSelected(c.date)}
                aria-label={`${formatRelativeDate(c.date, today)}${a ? `, ${a.events.length} event${a.events.length === 1 ? "" : "s"}, ${a.tasks.length} task${a.tasks.length === 1 ? "" : "s"}${studied ? `, studied ${formatMinutes(a.studyMinutes)}` : ""}` : ""}`}
                aria-pressed={isSel}
                className={clsx(
                  "relative flex size-9 flex-col items-center justify-center rounded-full text-small tabular transition-[transform,background-color] duration-200 hover:scale-110 active:scale-95 sm:size-10",
                  !c.inMonth && "text-fg-3/60",
                  c.inMonth && "text-fg",
                  studied && !isToday && "bg-[var(--tile-mint)] !text-[var(--tile-fg)]",
                  isToday && "bg-fg font-semibold !text-bg",
                  isSel && !isToday && "ring-2 ring-accent",
                  isSel && isToday && "ring-2 ring-accent ring-offset-2 ring-offset-surface"
                )}
              >
                {c.day}
                {(hasEvents || hasTasks) && (
                  <span className="absolute bottom-1 flex gap-0.5" aria-hidden>
                    {hasEvents && <span className={clsx("size-1 rounded-full", isToday ? "bg-bg" : "bg-[var(--hero-to)]")} />}
                    {hasTasks && <span className={clsx("size-1 rounded-full", isToday ? "bg-bg" : "bg-accent")} />}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-fg-3">
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-[var(--tile-mint)] ring-1 ring-border-strong" aria-hidden />Studied</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-[var(--hero-to)]" aria-hidden />Class / event</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-accent" aria-hidden />Planned task</span>
      </div>

      <div className="mt-4 border-t border-border pt-4">
        <div className="mb-2.5 flex items-baseline justify-between">
          <p className="text-h3">{formatRelativeDate(selected, today)}</p>
          {day && day.studyMinutes > 0 && <span className="text-caption font-medium text-accent">Studied {formatMinutes(day.studyMinutes)}</span>}
        </div>
        {!day || (day.events.length === 0 && day.tasks.length === 0) ? (
          <div className="tile tile-mint flex items-center gap-3 p-3.5">
            <CalendarHeart size={20} className="shrink-0" aria-hidden />
            <p className="text-small">Nothing booked. A free day is a good day to get ahead, or to rest.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {day.events.map((e) => (
              <li key={e.id} className="tile tile-mint flex items-center gap-3 p-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#1a2230]"><BookOpen size={16} aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-small font-medium">{e.title}</span>
                  <span className="text-meta text-[var(--tile-fg-2)]">{formatHHMMForDisplay(e.start)}–{formatHHMMForDisplay(e.end)}</span>
                </span>
              </li>
            ))}
            {day.tasks.map((t) => (
              <li key={t.id}>
                <Link href="/plan" className="tile tile-lilac tile-lift flex items-center gap-3 p-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#1a2230]">
                    {t.status === "COMPLETED" ? <Check size={16} aria-hidden /> : <CircleDot size={16} aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={clsx("block truncate text-small font-medium", t.status === "COMPLETED" && "line-through opacity-70")}>{t.title}</span>
                    <span className="text-meta text-[var(--tile-fg-2)]">{t.start ? `${formatHHMMForDisplay(t.start)} · ` : ""}{formatMinutes(t.minutes)}{t.subject ? ` · ${t.subject}` : ""}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
