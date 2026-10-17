export const USERS = [
  { name: "Sagar", slug: "sagar" },
  { name: "Mighty", slug: "mighty" },
];

export const SUBJECTS = [
  {
    name: "AI & Its Applications",
    color: "#6366f1",
    icon: "brain",
    priority: "P1",
    targetHoursPerWeek: 4,
    description:
      "Understand how modern AI/LLMs work, write and evaluate prompts, embeddings and vector databases, RAG, APIs/workflows and AI agents. Build a practical RAG application.",
    recurringRequirements: [
      "Build portfolio on GitHub",
      "Build at least two projects/apps",
      "Explore/build an agent",
      "Launch 3 apps on Product Hunt",
      "Study course concepts",
      "Complete practical work",
    ],
  },
  {
    name: "Business Framework",
    color: "#d97706",
    icon: "briefcase",
    priority: "P2",
    targetHoursPerWeek: 2,
    description: "Read HBR articles, complete class work, do analysis. Track readings separately from classwork.",
    recurringRequirements: ["Read one HBR article / week", "Complete class work", "Do analysis"],
  },
  {
    name: "SID / Class Morphing",
    color: "#0d9488",
    icon: "shuffle",
    priority: "P2",
    targetHoursPerWeek: 2,
    description: "Weekly revision, solve one case/problem. Track cases separately; schedule revision rather than only reading.",
    recurringRequirements: ["Weekly revision", "Solve one case/problem / week"],
  },
  {
    name: "Finance",
    color: "#059669",
    icon: "banknote",
    priority: "P1",
    targetHoursPerWeek: 3,
    description: "Weekly revision, practice problems, track weak concepts. Prioritize problem-solving over passive reading.",
    recurringRequirements: ["Weekly revision", "Practice problems", "Track weak concepts"],
  },
  {
    name: "Data",
    color: "#2563eb",
    icon: "database",
    priority: "P2",
    targetHoursPerWeek: 2,
    description: "Classwork may be sufficient for some topics; schedule one deeper practice session where needed. Track practical exercises and confidence by topic.",
    recurringRequirements: ["One deeper practice session / week", "Track practical exercises"],
  },
  {
    name: "Power of Communication",
    color: "#db2777",
    icon: "mic",
    priority: "P2",
    targetHoursPerWeek: 2,
    description: "Maintain a Story Bank, practice B2C/business English, practice pitches. Track presentation/pitch practice separately from theory.",
    recurringRequirements: ["Maintain Story Bank", "One structured speaking practice session / week", "Practice pitches"],
  },
  {
    name: "The Art of Selling",
    color: "#ea580c",
    icon: "handshake",
    priority: "P2",
    targetHoursPerWeek: 2,
    description: "Revise after every class, practice concepts rather than only rereading. Track sales cases/practice separately.",
    recurringRequirements: ["Revise after every class", "Practice concepts (not just reread)"],
  },
  {
    name: "Entrepreneurship",
    color: "#7c3aed",
    icon: "rocket",
    priority: "P2",
    targetHoursPerWeek: 2,
    description: "Maintain course-specific tasks, track class learning and practical/business application.",
    recurringRequirements: ["Track class learning", "Track practical/business application"],
  },
];


/** Sample content for the throwaway demo database only: no personal data. */
export const DEMO_TASKS = [
  { subject: "Finance", title: "Solve 6 ratio problems", taskType: "PRACTICE", priority: "P1", minutes: 40 },
  { subject: "AI & Its Applications", title: "Prompting practice: 5 prompts, 5 critiques", taskType: "PRACTICE", priority: "P2", minutes: 35 },
  { subject: "Data", title: "Build one pivot table and answer 4 questions", taskType: "PRACTICE", priority: "P1", minutes: 45 },
  { subject: "Power of Communication", title: "Record a 1-minute pitch and play it back", taskType: "SPEAKING", priority: "P2", minutes: 20 },
  { subject: "The Art of Selling", title: "Role-play a discovery call", taskType: "PRACTICE", priority: "P3", minutes: 25 },
];

export const DEMO_TOPICS = [
  { subject: "Finance", names: ["Profitability ratios", "DuPont analysis", "Working capital"] },
  { subject: "AI & Its Applications", names: ["How LLMs work", "Embeddings", "RAG pipeline"] },
];
