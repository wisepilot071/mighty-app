import { getCurrentUser } from "@/lib/current-user";
import { SettingsClient } from "@/components/SettingsClient";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  return (
    <SettingsClient
      profile={{ slug: user.slug, name: user.name, avatar: user.avatar }}
      initial={{
        earliestStudyStart: user.earliestStudyStart,
        dailyEndTime: user.dailyEndTime,
        protectedBreaks: user.protectedBreaks,
        bufferPercent: user.bufferPercent,
        minBlockMinutes: user.minBlockMinutes,
        maxBlockMinutes: user.maxBlockMinutes,
        maxDailySubjects: user.maxDailySubjects,
        weeklyTargetMinutes: user.weeklyTargetMinutes,
      }}
    />
  );
}
