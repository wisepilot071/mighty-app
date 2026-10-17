import { redirect } from "next/navigation";
import { getCurrentUser, getAllUsers } from "@/lib/current-user";
import { Nav } from "@/components/Nav";
import { UserSwitcher } from "@/components/UserSwitcher";
import { Brand } from "@/components/Brand";
import { IS_DEMO } from "@/lib/db";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user || !user.onboardingComplete) {
    redirect("/onboarding");
  }
  const users = (await getAllUsers()).map((u) => ({ slug: u.slug, name: u.name, avatar: u.avatar }));

  return (
    <div className="app-backdrop min-h-screen md:pl-60">
      {IS_DEMO && (
        <div role="note" className="bg-[var(--tile-yellow)] px-4 py-1.5 text-center text-caption font-medium text-[var(--tile-fg)] md:ml-0">
          Demo mode: sample data that resets. Mesa sync and Telegram alerts are switched off.
        </div>
      )}
      <Nav userSwitcher={<UserSwitcher users={users} currentSlug={user.slug} placement="up" dark />} />
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-bg/90 px-4 backdrop-blur md:hidden">
        <Brand size={28} />
        <UserSwitcher users={users} currentSlug={user.slug} compact />
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 md:px-8 md:pb-14 md:pt-10">{children}</main>
    </div>
  );
}
