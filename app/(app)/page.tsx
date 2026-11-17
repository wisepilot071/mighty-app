import Link from "next/link";
import { AlertTriangle, ArrowUpRight, BookOpenCheck, CalendarCheck2, CircleCheck, Flame, Repeat2, Sparkles } from "lucide-react";
import clsx from "clsx";
import { requireUser } from "@/lib/auth";
import { getAcceptedTasksForDate, getRevisionDueCount } from "@/lib/data";
import { getAttention } from "@/lib/attention";
import { getDashboardData } from "@/lib/dashboard";
import { buildWeek, followThrough } from "@/lib/hourplan";
import { HourCheckIn } from "@/components/dash/HourCheckIn";
import { homeNotices } from "@/lib/notices";
import { Deadlines } from "@/components/dash/Deadlines";
import { upcomingDeadlines } from "@/lib/deadlines";
import { recentNotes } from "@/lib/notes/access";
import { FreshNotes } from "@/components/notes/FreshNotes";
import { NotificationBell } from "@/components/NotificationBell";
import { todayISO, formatMinutes, formatHHMMForDisplay, nowHHMM } from "@/lib/time";
import { Avatar } from "@/components/Avatar";
import { Button, Card, SectionHeader } from "@/components/ui";
import { SubjectIcon } from "@/components/SubjectIcon";
import { NowButton } from "@/components/NowButton";
import { Mascot } from "@/components/dash/Mascot";
import { CountUp } from "@/components/dash/fx";
import { Ring, Radar, Sparkline, WeekBars } from "@/components/dash/charts";
import { MonthCalendar } from "@/components/dash/MonthCalendar";
import { FocusTimer } from "@/components/dash/FocusTimer";
import { SceneBanner } from "@/components/scene/SceneBanner";
import { LibraryScene } from "@/components/scene/LibraryScene";

export const dynamic = "force-dynamic";

const TILES = ["tile-mint", "tile-pink", "tile-yellow", "tile-lilac"] as const;

export default async function HomePage() {
  const user = await requireUser();
  const date = todayISO();

  const [accepted, attention, week, revisionDue, dash, notices, deadlines, fresh, follow] = await Promise.all([
    getAcceptedTasksForDate(user.id, date),
    getAttention(user.id),
    buildWeek(user),
    getRevisionDueCount(user.id, date),
    getDashboardData(user.id),
    homeNotices(user),
    upcomingDeadlines(user),
    recentNotes(user, 4).catch(() => []),
    followThrough(user.id).catch(() => ({ todayDone: 0, todayDue: 0, weekDone: 0, weekDue: 0 })),
  ]);

  // today's activities: the hours the student planned, plus any tasks they scheduled for today
  const todayPlan = week.days[0];
  const hoursToday = todayPlan.slots.filter((s) => s.mine);
  // hours whose time has passed but were not ticked off stay listed (after the upcoming ones), so Home always
  // agrees with the Plan page about what today holds
  const fromHours = hoursToday
    .filter((s) => !s.mine!.done)
    .map((s) => ({ task: { id: `hour-${s.start}`, title: s.mine!.note || `${s.mine!.subject ?? "Study"} time`, scheduledStart: s.start, estimatedMinutes: 60, priority: s.past ? "Earlier today, not ticked off" : s.mine!.source === "SUGGESTED" ? "Suggested" : "My plan", status: "NOT_STARTED", actualMinutes: null as number | null, past: !!s.past, ended: s.ended }, subjectName: s.mine!.subject, subjectColor: s.mine!.color }));
  const fromTasks = accepted.filter((a) => a.task.status !== "COMPLETED").map((a) => ({ task: { id: a.task.id, title: a.task.title, scheduledStart: a.task.scheduledStart, estimatedMinutes: a.task.estimatedMinutes, priority: a.task.priority as string, status: a.task.status, actualMinutes: a.task.actualMinutes, past: false, ended: false }, subjectName: a.subjectName, subjectColor: a.subjectColor }));
  const pending = [...fromHours, ...fromTasks].sort((x, y) => Number(x.task.past) - Number(y.task.past) || (x.task.scheduledStart ?? "99").localeCompare(y.task.scheduledStart ?? "99"));
  const doneHours = hoursToday.filter((s) => s.mine!.done).length;
  const doneTasks = accepted.filter((a) => a.task.status === "COMPLETED");
  const completedToday = doneHours + doneTasks.length;
  const plannedMinutes = pending.reduce((s, a) => s + a.task.estimatedMinutes, 0);
  const doneMinutes = doneHours * 60 + doneTasks.reduce((s, a) => s + (a.task.actualMinutes ?? a.task.estimatedMinutes), 0);
  const freeMinutes = todayPlan.slots.filter((s) => s.kind === "free" && !s.past && !s.mine).length * 60;
  const capacity = freeMinutes + plannedMinutes;
  const over = 0;
  const next = pending.find((p) => !p.task.past)?.task;
  const delta = dash.weekTotal - dash.lastWeekTotal;
  const hour = Number(nowHHMM().slice(0, 2)); // India time, wherever the server runs

  // mascot lines come from real state, most useful first
  const lines: string[] = [];
  const dueSoon = attention.find((a) => a.id.startsWith("due:"));
  if (dueSoon) lines.push(`Heads up: ${dueSoon.title} is due soon. ${dueSoon.detail?.split(" · ")[1] ?? ""}`.trim());
  if (next) lines.push(`Next up: ${next.title.replace(/[.!?]+$/, "")}. Small steps, big wins!`);
  if (attention.some((a) => a.id === "overdue")) lines.push("One overdue thing is nagging. Knock it out first?");
  if (dash.streak > 1) lines.push(`${dash.streak}-day streak 🔥 Don't break the chain!`);
  if (pending.length === 0 && completedToday > 0) lines.push("All done for today! Rest is part of the plan 😴");
  if (capacity <= 0) lines.push("No study window left today. Tomorrow is a fresh start 🌙");
  lines.push("25 focused minutes beat 2 hours of doom-scrolling.", "Tap me anytime. I like attention 😎", "Explain it out loud. If you can, you know it.");

  const attentionItems = attention.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* header */}
      <SceneBanner className="animate-tile flex min-h-32 flex-wrap items-center justify-between gap-4 px-5 py-6 text-[var(--scene-ink)] md:px-8">
        <LibraryScene kind="reading" className="scene-art" />
        <div>
          <h1 className="text-display">
            Welcome back, {user.name} <span className="animate-wave" aria-hidden>👋</span>
          </h1>
          <p className="mt-1 text-small opacity-80">
            {hour < 12 ? "Let's make today count." : hour < 18 ? "Afternoon push. You've got this." : "Evening mode: calm, focused, done."}
          </p>
        </div>
        <div className="flex items-center gap-3">
        <NotificationBell unread={notices.unread} className="hidden md:flex" />
        <div className="flex items-center gap-3 rounded-full bg-surface py-1.5 pl-1.5 pr-4 shadow-1 ring-1 ring-border">
          <span className="flex">
            <Avatar slug={user.slug} name={user.name} avatar={user.avatar} size={36} className="ring-2 ring-surface" />
          </span>
          <span className="text-small font-medium">{user.name}</span>
        </div>
        </div>
      </SceneBanner>

      <div className="animate-tile" style={{ ["--d" as string]: "80ms" }}>
        <Mascot lines={lines} />
      </div>

      {!user.recoveryHash && (
        <Link href="/settings#recovery" className="lift-soft flex items-center gap-3 rounded-[var(--radius-tile)] border border-[color-mix(in_srgb,var(--sun)_55%,var(--border))] bg-sun-soft px-4 py-3 text-small font-semibold text-[#5a3d00]">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sun text-[#3b2a00]">🔑</span>
          <span className="min-w-0 flex-1">Make your recovery code: if you ever forget your password, you won&apos;t need the Nexus token again.</span>
          <ArrowUpRight size={16} aria-hidden className="shrink-0" />
        </Link>
      )}

      <div className="animate-tile" style={{ ["--d" as string]: "120ms" }}>
        <Deadlines items={deadlines} unread={notices.unread} />
      </div>

      <FreshNotes notes={fresh} compact />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* ───────── left column ───────── */}
        <div className="min-w-0 space-y-8">
          {/* today's activities */}
          <section aria-labelledby="act-h">
            <h2 id="act-h" className="section-title mb-3 text-h1">
              Your activities today <span className="text-fg-3">({pending.length})</span>
            </h2>
            {follow.weekDue > 0 && (
              <p className="-mt-1 mb-3 text-small text-fg-2">
                {follow.todayDue > 0 ? `Today: ${follow.todayDone} of ${follow.todayDue} planned hour${follow.todayDue === 1 ? "" : "s"} done. ` : ""}
                This week you did <strong className="font-semibold text-fg">{follow.weekDone} of {follow.weekDue}</strong> planned hours ({Math.round((follow.weekDone / follow.weekDue) * 100)}%).
              </p>
            )}
            {pending.length === 0 ? (
              <div className="tile tile-mint animate-tile flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-h1 flex items-center gap-2">
                    {completedToday > 0 ? <><CircleCheck aria-hidden /> All done!</> : <><Sparkles aria-hidden /> A fresh page</>}
                  </p>
                  <p className="mt-1 max-w-md text-small text-[var(--tile-fg-2)]">
                    {completedToday > 0
                      ? `${completedToday} task${completedToday === 1 ? "" : "s"} finished, ${formatMinutes(doneMinutes)} studied. Go enjoy your evening.`
                      : capacity > 0 ? `You have ${formatMinutes(capacity)} free today. Plan it hour by hour, your way or with a suggestion.` : "No free hours left today. Tomorrow is a fresh start."}
                  </p>
                </div>
                {completedToday === 0 && capacity > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <Link href="/plan"><Button className="!bg-[#1a2230] !text-white">Plan my free hours</Button></Link>
                    <NowButton variant="secondary" />
                  </div>
                )}
              </div>
            ) : (
              <>
                <ul className="grid gap-4 sm:grid-cols-2">
                  {pending.slice(0, 4).map(({ task, subjectName, subjectColor }, i) => (
                    <li key={task.id} className={clsx("animate-tile relative", i === Math.min(pending.length, 4) - 1 && Math.min(pending.length, 4) % 2 === 1 && "sm:col-span-2")} style={{ ["--d" as string]: `${120 + i * 90}ms` }}>
                      <Link href="/plan" className={clsx("tile tile-lift group relative flex min-h-44 flex-col justify-between p-5", task.id.startsWith("hour-") && task.ended && "pb-16", TILES[i % TILES.length])}>
                        <span className="flex items-start justify-between gap-2">
                          <span className="rounded-full bg-white/80 px-2.5 py-1 text-caption font-medium text-[#1a2230]">
                            {task.scheduledStart ? formatHHMMForDisplay(task.scheduledStart) : "Anytime"} · {formatMinutes(task.estimatedMinutes)}
                          </span>
                          {i === 0 && !task.past && <span className="rounded-full bg-[#1a2230] px-2.5 py-1 text-caption font-medium text-white">Up next</span>}
                        </span>
                        <span>
                          <span className="mb-2 flex items-center gap-1.5 text-caption font-medium text-[var(--tile-fg-2)]">
                            <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: subjectColor ?? "currentColor" }} />
                            {subjectName ?? "General"} · {task.priority}
                          </span>
                          <span className="block text-h1 leading-tight">{task.title}</span>
                        </span>
                        <span className="arrow-btn absolute bottom-4 right-4 flex size-11 items-center justify-center rounded-full bg-white/90 text-[#1a2230]" aria-hidden>
                          <ArrowUpRight size={18} />
                        </span>
                      </Link>
                      {task.id.startsWith("hour-") && <HourCheckIn date={date} start={task.scheduledStart!} ended={task.ended} />}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <NowButton variant="ghost" label="Not sure? Ask for a suggestion" />
                  {pending.length > 4 && <Link href="/plan" className="text-small font-medium text-accent hover:underline">+{pending.length - 4} more in your plan</Link>}
                </div>
              </>
            )}
          </section>

          {/* study pulse */}
          <section aria-label="Study pulse" className="grid gap-4 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <div className="tile tile-hero animate-tile relative overflow-hidden p-5" style={{ ["--d" as string]: "200ms" }}>
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/10 [animation:shimmer-sweep_5s_ease-in-out_1.2s_infinite]" />
              <p className="text-small font-medium text-white/85">Study time · last 7 days</p>
              <p className="mt-1 text-display tabular" style={{ fontFamily: "var(--font-display)", fontSize: "2.75rem" }}>
                <CountUp value={dash.weekTotal} kind="minutes" />
              </p>
              <p className="mt-1 inline-flex items-center rounded-full bg-white/20 px-2.5 py-0.5 text-caption font-medium">
                {dash.lastWeekTotal === 0 && dash.weekTotal === 0 ? "Your first session starts the story" : delta >= 0 ? `▲ ${formatMinutes(delta)} vs last week` : `▼ ${formatMinutes(-delta)} vs last week`}
              </p>
              <div className="mt-3"><Sparkline values={dash.week.map((d) => d.minutes)} /></div>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-caption">
                <div><dt className="text-white/70">Done today</dt><dd className="text-meta">{formatMinutes(doneMinutes)}</dd></div>
                <div><dt className="text-white/70">Planned</dt><dd className="text-meta">{formatMinutes(plannedMinutes)}</dd></div>
                <div><dt className="text-white/70">Free</dt><dd className="text-meta">{formatMinutes(freeMinutes)}</dd></div>
              </dl>
            </div>

            <Card className="animate-tile !rounded-[var(--radius-tile)] p-5" style={{ ["--d" as string]: "280ms" }}>
              <p className="text-small font-medium text-fg-2">Today&apos;s capacity</p>
              <div className="mt-3 flex justify-center text-fg">
                <Ring size={150} thickness={15} label="Today's capacity" segments={[
                  { value: doneMinutes, color: "var(--accent)", label: "done" },
                  { value: plannedMinutes, color: "var(--hero-to)", label: "planned" },
                  { value: freeMinutes, color: "var(--border-strong)", label: "free" },
                ]}>
                  <span className="text-h1 tabular" style={{ fontFamily: "var(--font-display)" }}><CountUp value={freeMinutes} kind="minutes" /></span>
                  <span className="text-caption text-fg-3">still free</span>
                </Ring>
              </div>
              <ul className="mt-3 space-y-1 text-caption">
                <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-accent" aria-hidden />Done <span className="ml-auto text-meta">{formatMinutes(doneMinutes)}</span></li>
                <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-[var(--hero-to)]" aria-hidden />Planned <span className="ml-auto text-meta">{formatMinutes(plannedMinutes)}</span></li>
                <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-border-strong" aria-hidden />Free <span className="ml-auto text-meta">{formatMinutes(freeMinutes)}</span></li>
              </ul>
              {over > 0 && (
                <p role="status" className="mt-3 flex gap-2 rounded-xl bg-warning/10 p-2.5 text-caption text-warning">
                  <AlertTriangle size={14} className="mt-px shrink-0" aria-hidden />Plan is {formatMinutes(over)} over what fits. Move something to tomorrow.
                </p>
              )}
            </Card>
          </section>

          {/* learning progress */}
          <section aria-labelledby="lp-h">
            <h2 id="lp-h" className="mb-3 text-h1">Learning progress</h2>
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              {[
                { cls: "tile-mint", label: "Completed", sub: "this week", value: dash.completedThisWeek, href: "/plan", icon: <BookOpenCheck size={16} aria-hidden /> },
                { cls: "tile-yellow", label: "Day streak", sub: dash.streak > 0 ? "keep it burning" : "start today", value: dash.streak, href: "/plan", icon: <Flame size={16} className={dash.streak > 0 ? "animate-flicker text-[#e8590c]" : ""} aria-hidden /> },
                { cls: "tile-lilac", label: "Revision", sub: "due now", value: revisionDue, href: "/memory", icon: <Repeat2 size={16} aria-hidden /> },
              ].map((t, i) => (
                <Link key={t.label} href={t.href} className={clsx("tile tile-lift group relative animate-tile flex min-h-32 flex-col justify-between p-3.5 sm:p-4", t.cls)} style={{ ["--d" as string]: `${300 + i * 80}ms` }}>
                  <span className="flex items-center gap-1.5 text-small font-medium">{t.icon}{t.label}</span>
                  <span>
                    <span className="block text-display tabular" style={{ fontFamily: "var(--font-display)", fontSize: "2.25rem" }}><CountUp value={t.value} /></span>
                    <span className="text-caption text-[var(--tile-fg-2)]">{t.sub}</span>
                  </span>
                  <span className="arrow-btn absolute bottom-3 right-3 hidden size-8 items-center justify-center rounded-full bg-white/85 text-[#1a2230] sm:flex" aria-hidden><ArrowUpRight size={14} /></span>
                </Link>
              ))}
            </div>

            {dash.focusSubject ? (
              <Link href={`/subjects/${dash.focusSubject.id}`} className="tile tile-peach tile-lift group animate-tile relative mt-4 block p-5" style={{ ["--d" as string]: "500ms" }}>
                <span className="flex items-center gap-2.5">
                  <span className="flex size-10 items-center justify-center rounded-full bg-white/85 text-[#1a2230]"><SubjectIcon icon={dash.focusSubject.icon} size={18} aria-hidden /></span>
                  <span className="text-small font-medium">{dash.focusSubject.name}</span>
                </span>
                <span className="mt-4 flex items-center gap-1.5 text-caption text-[var(--tile-fg-2)]"><BookOpenCheck size={13} aria-hidden />{dash.focusSubject.done}/{dash.focusSubject.total} topics</span>
                <span className="mt-0.5 block text-h1">{dash.focusSubject.current ?? "Pick your next topic"}</span>
                <span className="mt-3 block h-2 overflow-hidden rounded-full bg-black/10" role="progressbar" aria-valuenow={Math.round((dash.focusSubject.done / dash.focusSubject.total) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`${dash.focusSubject.name} progress`}>
                  <span className="block h-full rounded-full bg-[#1a2230] transition-[width] duration-1000" style={{ width: `${Math.max(4, (dash.focusSubject.done / dash.focusSubject.total) * 100)}%` }} />
                </span>
                <span className="arrow-btn absolute right-4 top-4 flex size-9 items-center justify-center rounded-full bg-white/85 text-[#1a2230]" aria-hidden><ArrowUpRight size={16} /></span>
              </Link>
            ) : null}
          </section>

          {/* charts */}
          <section aria-label="Charts" className="grid gap-4 md:grid-cols-2">
            <Card className="animate-tile !rounded-[var(--radius-tile)] p-5" style={{ ["--d" as string]: "560ms" }}>
              <SectionHeader title="This week" description="Minutes studied per day" />
              <WeekBars days={dash.week} />
            </Card>
            <div className="tile tile-ink animate-tile p-5" style={{ ["--d" as string]: "640ms" }}>
              <h3 className="text-h3">Subject strength</h3>
              <p className="mb-2 text-caption text-white/60">From your Mesa marks and topic ratings</p>
              {dash.radar ? (
                <Radar axes={dash.radar} />
              ) : (
                <div className="flex min-h-48 flex-col items-center justify-center text-center text-small text-white/70">
                  <Sparkles size={22} className="mb-2 animate-float" aria-hidden />
                  Sync Nexus in Settings or rate a few topics, and your radar appears here.
                </div>
              )}
            </div>
          </section>
        </div>

        {/* ───────── right column ───────── */}
        <aside className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:flex xl:flex-col" aria-label="Schedule and tools">
          <div className="animate-tile" style={{ ["--d" as string]: "160ms" }}>
            <h2 className="mb-3 text-h1 xl:mt-[2.5rem]">Lesson schedule</h2>
            <MonthCalendar agenda={dash.agenda} today={date} />
          </div>
          <div className="animate-tile" style={{ ["--d" as string]: "320ms" }}>
            <FocusTimer suggestedMinutes={next?.estimatedMinutes ?? 25} taskTitle={next?.title ?? null} />
          </div>

          <section className="animate-tile md:col-span-2 xl:col-span-1" style={{ ["--d" as string]: "520ms" }}>
            <SectionHeader title="Needs attention" />
            {attentionItems.length === 0 ? (
              <Card variant="flat" padding="sm" className="flex items-center gap-2.5 !rounded-[var(--radius-tile)] text-small text-fg-2">
                <CircleCheck size={16} className="text-accent" aria-hidden /> Nothing urgent. You&apos;re on top of it.
              </Card>
            ) : (
              <Card padding="none" className="divide-y divide-border overflow-hidden !rounded-[var(--radius-tile)]">
                {attentionItems.map((a) => (
                  <Link key={a.id} href={a.href} className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-sunken/60">
                    <span className={clsx("flex size-8 shrink-0 items-center justify-center rounded-full", a.tone === "danger" && "bg-danger/10 text-danger", a.tone === "warning" && "bg-warning/10 text-warning", a.tone === "info" && "bg-info/10 text-info")}>
                      {a.tone === "info" ? <CalendarCheck2 size={15} aria-hidden /> : <AlertTriangle size={15} aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-small font-medium">{a.title}</span>
                      {a.detail && <span className="block truncate text-caption text-fg-3">{a.detail}</span>}
                    </span>
                    <ArrowUpRight size={14} className="shrink-0 text-fg-3 transition-transform group-hover:rotate-45" aria-hidden />
                  </Link>
                ))}
              </Card>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
