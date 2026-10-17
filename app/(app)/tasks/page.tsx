import { eq, and, ne } from "drizzle-orm";
import { getCurrentUser } from "@/lib/current-user";
import { getSubjects } from "@/lib/data";
import { db, schema } from "@/lib/db";
import { TasksClient } from "@/components/TasksClient";

export default async function TasksPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const subjects = await getSubjects(user.id);

  const rows = await db
    .select({ task: schema.tasks, subjectName: schema.subjects.name, subjectColor: schema.subjects.color })
    .from(schema.tasks)
    .leftJoin(schema.subjects, eq(schema.tasks.subjectId, schema.subjects.id))
    .where(and(eq(schema.tasks.userId, user.id), ne(schema.tasks.status, "COMPLETED")))
    .orderBy(schema.tasks.createdAt);

  const tasks = rows
    .filter((r) => r.task.status !== "BLOCKED")
    .map((r) => ({
      id: r.task.id,
      title: r.task.title,
      priority: r.task.priority,
      taskType: r.task.taskType,
      estimatedMinutes: r.task.estimatedMinutes,
      deadline: r.task.deadline,
      status: r.task.status,
      subjectName: r.subjectName,
      subjectColor: r.subjectColor,
    }));

  return (
    <TasksClient
      subjects={subjects.map((s) => ({ id: s.id, name: s.name, color: s.color }))}
      tasks={tasks}
    />
  );
}
