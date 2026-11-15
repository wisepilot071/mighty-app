import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { homeNotices } from "@/lib/notices";
import { Notifications } from "@/components/dash/Notifications";
import { MarkSeen } from "@/components/dash/MarkSeen";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

/** Everything new for this student: Nexus messages, class notes that are ready, and study invites. */
export default async function NotificationsPage() {
  const user = await requireUser();
  const notices = await homeNotices(user);
  return (
    <div className="space-y-4">
      <Notifications items={notices.items} unread={notices.unread} syncedAt={notices.syncedAt} show={20} />
      <MarkSeen unread={notices.unread} />
    </div>
  );
}
