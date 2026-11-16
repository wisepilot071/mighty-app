/**
 * Every area of StudyNest has its own signature colour, so a student always knows where they are and the value of
 * each area (notes, plan, growth, friends, calendar) is easy to spot. `rail` is the bright version used on the dark
 * navigation rail; the page colours themselves live in globals.css under [data-tab].
 */
export type TabKey = "home" | "notes" | "plan" | "growth" | "together" | "notifications" | "subjects" | "memory" | "calendar" | "tasks" | "settings";

export const TAB_RAIL: Record<TabKey, string> = {
  home: "#7fa8ff", // nest blue
  notes: "#ffc94a", // honey
  plan: "#4fdc9f", // fern
  growth: "#ff8fa3", // coral rose
  together: "#b896ff", // plum
  notifications: "#ffa36b", // sunset
  subjects: "#8fb3ff", // periwinkle
  memory: "#7fd7e8", // glacier
  calendar: "#5fd6cf", // lagoon
  tasks: "#f59ad0", // orchid
  settings: "#c3cad6", // pebble
};

export function tabFor(pathname: string): TabKey {
  if (pathname === "/") return "home";
  const first = pathname.split("/")[1];
  const map: Record<string, TabKey> = {
    notes: "notes",
    plan: "plan",
    insights: "growth",
    together: "together",
    notifications: "notifications",
    subjects: "subjects",
    memory: "memory",
    calendar: "calendar",
    tasks: "tasks",
    settings: "settings",
  };
  return map[first] ?? "home";
}
