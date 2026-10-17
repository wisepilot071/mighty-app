import { db, schema } from "./index";
import { eq } from "drizzle-orm";

const USERS = [
  { name: "Sagar", slug: "sagar" },
  { name: "Mighty", slug: "mighty" },
];

const SUBJECTS = [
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

async function seed() {
  for (const u of USERS) {
    const existing = await db.select().from(schema.users).where(eq(schema.users.slug, u.slug)).get();
    let userId: string;
    if (existing) {
      userId = existing.id;
      console.log(`User ${u.name} already exists, skipping user creation.`);
    } else {
      const [created] = await db
        .insert(schema.users)
        .values({ name: u.name, slug: u.slug })
        .returning();
      userId = created.id;
      console.log(`Created user ${u.name}`);
    }

    const existingSubjects = await db
      .select()
      .from(schema.subjects)
      .where(eq(schema.subjects.userId, userId));

    if (existingSubjects.length > 0) {
      console.log(`  Subjects already seeded for ${u.name}, skipping.`);
      continue;
    }

    for (let i = 0; i < SUBJECTS.length; i++) {
      const s = SUBJECTS[i];
      await db.insert(schema.subjects).values({
        userId,
        name: s.name,
        color: s.color,
        icon: s.icon,
        priority: s.priority,
        targetHoursPerWeek: s.targetHoursPerWeek,
        description: s.description,
        recurringRequirements: s.recurringRequirements,
        order: i,
      });
    }
    console.log(`  Seeded ${SUBJECTS.length} subjects for ${u.name}`);
  }
}

seed()
  .then(() => {
    console.log("Seed complete.");
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
