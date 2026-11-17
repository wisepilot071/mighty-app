import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { Nav } from "@/components/Nav";
import { AccountMenu } from "@/components/AccountMenu";
import { Brand } from "@/components/Brand";
import { db, schema } from "@/lib/db";
import { getUrgentDeadlineCount } from "@/lib/data";
import { addDaysISO, istTime, todayISO } from "@/lib/time";
import { Ambience } from "@/components/scene/Ambience";
import { ChatDock } from "@/components/chat/ChatDock";
import { PresenceBeat } from "@/components/together/PresenceBeat";
import { AutoSync } from "@/components/AutoSync";
import { CheckInPrompt } from "@/components/dash/CheckInPrompt";
import { NotificationBell } from "@/components/NotificationBell";
import { homeNotices } from "@/lib/notices";
import { TabStage } from "@/components/TabStage";
import { isOwner } from "@/lib/owner";

/** Time of day in India (IST), which picks the library scene palette. */
function daypart(): "dawn" | "day" | "dusk" | "night" {
  const h = Number(istTime(new Date()).slice(0, 2));
  if (h >= 5 && h < 8) return "dawn";
  if (h >= 8 && h < 17) return "day";
  if (h >= 17 && h < 20) return "dusk";
  return "night";
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Signed-out visitors go to /login. Everything under (app) is the signed-in student's own data.
  const user = await requireUser();
  if (!user.onboardingComplete) redirect("/onboarding");

  const part = daypart();
  const [urgent, waiting, notices] = await Promise.all([
    getUrgentDeadlineCount(user.id, addDaysISO(todayISO(), 1)),
    db.select({ id: schema.studyBuddies.id }).from(schema.studyBuddies).where(and(eq(schema.studyBuddies.addresseeId, user.id), eq(schema.studyBuddies.status, "PENDING"))),
    homeNotices(user).catch(() => ({ unread: 0 })),
  ]);

  return (
    <div className="app-backdrop min-h-screen md:pl-60" data-daypart={part} data-rain={urgent > 0 ? "1" : "0"}>
      <Ambience daypart={part} rain={urgent > 0} />
      <PresenceBeat />
      <AutoSync lastSyncAt={user.lastSyncAt} />
      <CheckInPrompt />
      <Nav owner={isOwner(user)} pendingInvites={waiting.length} unreadNotices={notices.unread} account={<AccountMenu name={user.name} slug={user.slug} avatar={user.avatar} placement="up" dark />} />
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-bg/90 px-4 backdrop-blur md:hidden">
        <Brand size={28} />
        <span className="flex items-center gap-2">
          <NotificationBell unread={notices.unread} className="!size-9" />
          <AccountMenu name={user.name} slug={user.slug} avatar={user.avatar} compact />
        </span>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 md:px-8 md:pb-14 md:pt-10"><TabStage>{children}</TabStage></main>
      <ChatDock key={user.id} slug={user.slug} name={user.name} avatar={user.avatar} />
    </div>
  );
}
