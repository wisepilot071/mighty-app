import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { togetherState } from "@/lib/together";
import { TogetherClient } from "@/components/together/TogetherClient";

export const metadata: Metadata = { title: "Study together" };
export const dynamic = "force-dynamic";

export default async function TogetherPage() {
  const user = await requireUser();
  return <TogetherClient initial={await togetherState(user)} />;
}
