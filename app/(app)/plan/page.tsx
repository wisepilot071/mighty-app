import { getCurrentUser } from "@/lib/current-user";
import { getAcceptedTasksForDate, getUnconfirmedEvents } from "@/lib/data";
import { todayISO, formatDateLabel } from "@/lib/time";
import { PlanClient } from "@/components/PlanClient";

export const dynamic = "force-dynamic";

export default async function PlanPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const date = todayISO();

  const accepted = await getAcceptedTasksForDate(user.id, date);
  const unconfirmed = await getUnconfirmedEvents(user.id);

  const acceptedTasks = accepted.map(({ task, subjectName, subjectColor }) => ({
    id: task.id,
    title: task.title,
    subjectName,
    subjectColor,
    priority: task.priority,
    taskType: task.taskType,
    estimatedMinutes: task.estimatedMinutes,
    status: task.status,
    scheduledStart: task.scheduledStart,
    scheduledEnd: task.scheduledEnd,
    topicId: task.topicId,
  }));

  return <PlanClient date={date} dateLabel={formatDateLabel(date)} acceptedTasks={acceptedTasks} hasUnconfirmedEvents={unconfirmed.length > 0} />;
}
