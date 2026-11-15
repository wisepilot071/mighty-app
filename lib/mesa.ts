import type { AnnouncementFact } from "./announcement-facts";
const URL_ = process.env.MESA_MCP_URL || "https://students.mesaschool.co.in/mcp";

/** A plausible Nexus MCP token: one unbroken run of URL-safe characters. Nexus itself decides whether it is real. */
export const TOKEN_SHAPE = /^[A-Za-z0-9._~+/=-]{20,512}$/;

export class NexusAuthError extends Error {
  constructor() {
    super("Nexus did not accept that token");
  }
}

// Read-only wrapper: delete_notification is deliberately not exposed.
const READ_ONLY_TOOLS = new Set([
  "get_me",
  "get_schedule",
  "list_courses",
  "get_course_content",
  "get_material",
  "list_assignments",
  "get_assignment",
  "get_grades",
  "get_attendance_summary",
  "list_announcements",
  "list_notifications",
]);

/** Calls one read-only Nexus tool as the student who owns `token`. The token is never logged. */
export async function mesaCall<T = unknown>(token: string, tool: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!READ_ONLY_TOOLS.has(tool)) throw new Error(`Tool not allowed: ${tool}`);
  const res = await fetch(URL_, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } }),
    signal: AbortSignal.timeout(25_000),
  });
  if (res.status === 401 || res.status === 403) throw new NexusAuthError();
  if (!res.ok) throw new Error(`Nexus responded ${res.status}`);
  const json = await res.json();
  if (json.error) {
    if (/unauthor|forbidden|token|expired|invalid/i.test(json.error.message ?? "")) throw new NexusAuthError();
    throw new Error(json.error.message ?? "Nexus error");
  }
  if (json.result?.isError) throw new Error(String(json.result?.content?.[0]?.text ?? "Nexus tool error").slice(0, 200));
  return (json.result?.structuredContent ?? JSON.parse(json.result?.content?.[0]?.text?.split("\n").slice(1).join("\n") ?? "{}")) as T;
}

export interface MesaCourse {
  id: string;
  title: string;
  term: string;
  type?: string;
  instructor: string | null;
  instructorLinkedIn: string | null;
  description?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

export interface MesaSnapshot {
  syncedAt: string;
  profile?: { name: string; enrollmentNo: string; program: string; batch: string } | null;
  currentTerm?: string | null;
  courses: MesaCourse[];
  attendance: { course: string; term: string; attended: number; total: number; percentage: number }[];
  grades: { assignment: string; course: string; marks: number; maxMarks: number | null; feedback: string | null }[];
  announcements: { id: string; title: string; postedAt: string }[];
  unsubmitted: { title: string; course: string | null; dueAt: string | null; allowLate: boolean; cutoffAt: string | null }[];
  /** What Nexus has told the student lately. Text written by other people: shown as plain text only. */
  notifications?: { id: string; type: string; title: string; body: string; read: boolean; createdAt: string; courseId: string | null }[];
  unreadNotifications?: number;
  /** Deadlines and exams stated in announcement text, keyed by announcement id (read once per announcement). */
  announcementFacts?: Record<string, AnnouncementFact[]>;
}
export interface MesaNotifications {
  unreadCount?: number;
  notifications?: { id: string; type: string; title?: string; body?: string; read?: boolean; createdAt: string; links?: { courseId?: string } }[];
}

export interface MesaMe {
  name: string;
  email?: string;
  enrollmentNo: string;
  program: string;
  batch: string;
}
export interface MesaSchedule {
  events: { title: string; type: string; cancelled: boolean; start: string; end: string; room: string | null; term?: string | null; course?: string | null }[];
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
  courses: MesaCourse[];
}
export interface MesaAnnouncements {
  announcements: (MesaSnapshot["announcements"][number] & { body?: string | null; course?: string | null })[];
}
