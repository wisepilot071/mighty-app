import { getCurrentUser, getOtherUser } from "@/lib/current-user";
import { getDuoSnapshot } from "@/lib/data";
import { db, schema } from "@/lib/db";
import { or, eq, desc } from "drizzle-orm";
import { DuoClient } from "@/components/DuoClient";

export default async function DuoPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const other = await getOtherUser(user.id);

  const me = await getDuoSnapshot(user.id);
  const them = other ? await getDuoSnapshot(other.id) : null;

  const messages = other
    ? await db
        .select()
        .from(schema.duoMessages)
        .where(or(eq(schema.duoMessages.fromUserId, user.id), eq(schema.duoMessages.toUserId, user.id)))
        .orderBy(desc(schema.duoMessages.createdAt))
        .limit(20)
    : [];

  return (
    <DuoClient
      me={{ ...me, name: user.name, slug: user.slug, avatar: user.avatar }}
      them={them ? { ...them, name: other!.name, slug: other!.slug, avatar: other!.avatar } : null}
      messages={messages}
      myUserId={user.id}
    />
  );
}
