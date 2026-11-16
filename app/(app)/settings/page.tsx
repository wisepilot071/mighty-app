import { requireUser } from "@/lib/auth";
import { getSubjects } from "@/lib/data";
import { hasToken } from "@/lib/nexus-token";
import { formatISTShort } from "@/lib/time";
import { SettingsClient } from "@/components/SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const [subjects, connected] = await Promise.all([getSubjects(user.id), hasToken(user.id)]);

  return (
    <SettingsClient
      profile={{ slug: user.slug, name: user.name, avatar: user.avatar }}
      subjects={subjects.map((s) => ({ id: s.id, name: s.name, color: s.color, icon: s.icon, priority: s.priority }))}
      showInDirectory={user.showInDirectory}
      hasRecoveryCode={!!user.recoveryHash}
      connection={{ connected, lastSync: user.lastSyncAt ? formatISTShort(user.lastSyncAt) : null, term: user.currentTerm, program: user.program, slug: user.slug }}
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
