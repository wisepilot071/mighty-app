import { getCurrentUser } from "@/lib/current-user";
import { buildInsights } from "@/lib/insights";
import { InsightsClient } from "@/components/InsightsClient";

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const { gaps, lacking, mentors, practice, syncedAt } = buildInsights(user.id);
  return <InsightsClient gaps={gaps} lacking={lacking} mentors={mentors} practice={practice} syncedAt={syncedAt} />;
}
