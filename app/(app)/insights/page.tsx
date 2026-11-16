import { requireUser } from "@/lib/auth";
import { buildInsights } from "@/lib/insights";
import { InsightsClient } from "@/components/InsightsClient";

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const user = await requireUser();
  const { gaps, lacking, mentors, practice, strengths, syncedAt } = await buildInsights(user.id);
  return <InsightsClient gaps={gaps} lacking={lacking} mentors={mentors} practice={practice} strengths={strengths} syncedAt={syncedAt} />;
}
