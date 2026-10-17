const URL_ = process.env.MESA_MCP_URL || "https://students.mesaschool.co.in/mcp";

export function isMesaConfigured() {
  return !!process.env.MESA_PAT;
}

// Read-only wrapper: delete_notification is deliberately not exposed.
const READ_ONLY_TOOLS = new Set([
  "get_me",
  "get_schedule",
  "list_courses",
  "list_assignments",
  "get_assignment",
  "get_grades",
  "get_attendance_summary",
  "list_announcements",
  "list_notifications",
]);

export async function mesaCall<T = unknown>(tool: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!READ_ONLY_TOOLS.has(tool)) throw new Error(`Tool not allowed: ${tool}`);
  const res = await fetch(URL_, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.MESA_PAT}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } }),
  });
  if (!res.ok) throw new Error(`Mesa MCP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(json.error.message ?? "Mesa MCP error");
  return (json.result?.structuredContent ?? JSON.parse(json.result?.content?.[0]?.text?.split("\n").slice(1).join("\n") ?? "{}")) as T;
}

export interface MesaSnapshot {
  syncedAt: string;
  profile?: { name: string; enrollmentNo: string; program: string; batch: string } | null;
  courses: { title: string; term: string; instructor: string | null; instructorLinkedIn: string | null }[];
  attendance: { course: string; term: string; attended: number; total: number; percentage: number }[];
  grades: { assignment: string; course: string; marks: number; maxMarks: number | null; feedback: string | null }[];
  announcements: { id: string; title: string; postedAt: string }[];
  unsubmitted: { title: string; course: string | null; dueAt: string | null; allowLate: boolean; cutoffAt: string | null }[];
}

export interface MesaMe {
  name: string;
  enrollmentNo: string;
  program: string;
  batch: string;
}
export interface MesaSchedule {
  events: { title: string; type: string; cancelled: boolean; start: string; end: string; room: string | null }[];
}
export interface MesaAssignments {
  assignments: {
    id: string;
    title: string;
    course: string | null;
    dueAt: string | null;
    cutoffAt: string | null;
    allowLate: boolean;
    submissionStatus: string;
  }[];
}
export interface MesaAttendance {
  courses: MesaSnapshot["attendance"];
}
export interface MesaGrades {
  assignmentMarks: { assignmentId: string; assignment: string; course: string; marks: string; maxMarks: string | null; feedback: string | null }[];
}
export interface MesaCourses {
  courses: MesaSnapshot["courses"];
}
export interface MesaAnnouncements {
  announcements: MesaSnapshot["announcements"];
}
