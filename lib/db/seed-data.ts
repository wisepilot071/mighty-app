export const USERS = [
  { name: "Sagar", slug: "sagar" },
  { name: "Mighty", slug: "mighty" },
];

/**
 * Term 2 subjects. priority is how the planner treats the subject: P0 is a focus subject (scheduled first, a
 * practice task every day), P1 needs extra work (boosted, a practice task every other day), P2 is normal.
 */
export const SUBJECTS = [
  {
    name: "Operations & Supply Chain",
    color: "#0ea5e9",
    icon: "truck",
    priority: "P0",
    targetHoursPerWeek: 5,
    description: "Prof. Brish and Prof. Achal Bassamboo. A focus subject: practise on cases and numbers, not just notes.",
    recurringRequirements: [
      "Review the latest class and redo one numerical without looking",
      "Work one case end to end and write down the decision rule",
      "Summarise the last session in 5 lines without notes",
      "Check one real supply chain against the model from class",
    ],
  },
  {
    name: "Data",
    color: "#2563eb",
    icon: "database",
    priority: "P0",
    targetHoursPerWeek: 5,
    description: "Data 102 with Prof. Vinay Sharma and SQL with Ziyaad. A focus subject: practise queries and workbooks every day.",
    recurringRequirements: [
      "Write and run 5 SQL queries on the bookings, properties and users tables",
      "Redo one Data 102 workbook exercise before looking at the answer",
      "Explain one query or formula out loud, line by line",
      "Go back over the mistakes from your last graded work and fix them",
    ],
  },
  {
    name: "First Principles Lab",
    color: "#f59e0b",
    icon: "lightbulb",
    priority: "P1",
    targetHoursPerWeek: 4,
    description: "Prof. Pranjal Bangani. Needs extra work: rebuild the argument from the ground up after each session.",
    recurringRequirements: [
      "Reread the last session deck and write the 3 assumptions it rests on",
      "Rebuild the last case argument from first principles in 5 lines",
      "Write what would have to be true for the idea to work",
      "Prepare one question for Prof. Pranjal's office hours",
    ],
  },
  {
    name: "Power of Communication",
    color: "#db2777",
    icon: "mic",
    priority: "P1",
    targetHoursPerWeek: 3,
    description: "Needs extra work. Short, regular speaking practice beats one long session.",
    recurringRequirements: [
      "Record a 2-minute explanation of today's class and play it back",
      "Rewrite one answer in half the words",
      "Practise a 60-second pitch out loud",
      "Add one story to your Story Bank",
    ],
  },
  {
    name: "AI & Its Applications",
    color: "#6366f1",
    icon: "brain",
    priority: "P2",
    targetHoursPerWeek: 3,
    description: "AI with Mihirr Sose. Understand how modern AI works, build and test with it, and keep your portfolio moving.",
    recurringRequirements: ["Build portfolio on GitHub", "Study course concepts", "Complete practical work"],
  },
  {
    name: "B2B Sales",
    color: "#ea580c",
    icon: "handshake",
    priority: "P2",
    targetHoursPerWeek: 2,
    description: "Parikshit Jhajharia. Read the pre-read before class; the individual Deal Desk project is worth 40 course points.",
    recurringRequirements: ["Read the session pre-read before class", "Work on the Deal Desk project"],
  },
  {
    name: "Business Metrics & Mindset",
    color: "#0d9488",
    icon: "gauge",
    priority: "P2",
    targetHoursPerWeek: 2,
    description: "Meet Kotak. Revise after every class and review the post-read case.",
    recurringRequirements: ["Revise after every class", "Review the post-read case"],
  },
  {
    name: "Economics",
    color: "#059669",
    icon: "landmark",
    priority: "P2",
    targetHoursPerWeek: 2,
    description: "Ronak Pol, 2 to 21 November. Practise concepts rather than only rereading.",
    recurringRequirements: ["Revise after every class", "Practise concepts, not just reread"],
  },
  {
    name: "Growth",
    color: "#7c3aed",
    icon: "trending-up",
    priority: "P2",
    targetHoursPerWeek: 2,
    description: "Arshia Verma. Read the case before class and note one growth insight from each session.",
    recurringRequirements: ["Read the pre-read case before class", "Write one growth insight from each session"],
  },
];

/** Sample content for the throwaway demo database only: no personal data. */
export const DEMO_TASKS = [
  { subject: "Operations & Supply Chain", title: "Redo one inventory numerical from class", taskType: "PRACTICE", priority: "P1", minutes: 45 },
  { subject: "Data", title: "Write 5 SQL queries on the bookings table", taskType: "PRACTICE", priority: "P1", minutes: 45 },
  { subject: "First Principles Lab", title: "Rebuild the last case argument in 5 lines", taskType: "PRACTICE", priority: "P2", minutes: 30 },
  { subject: "Power of Communication", title: "Record a 2-minute explanation and play it back", taskType: "SPEAKING", priority: "P2", minutes: 20 },
  { subject: "AI & Its Applications", title: "Prompting practice: 5 prompts, 5 critiques", taskType: "PRACTICE", priority: "P2", minutes: 35 },
  { subject: "B2B Sales", title: "Read the Session 1 pre-read", taskType: "PRACTICE", priority: "P3", minutes: 25 },
];

export const DEMO_TOPICS = [
  { subject: "Operations & Supply Chain", names: ["Little's Law", "Inventory", "Order flow"] },
  { subject: "Data", names: ["SQL joins", "Aggregations", "Pivot tables"] },
  { subject: "AI & Its Applications", names: ["How LLMs work", "Embeddings", "RAG pipeline"] },
];
