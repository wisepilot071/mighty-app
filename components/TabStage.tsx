"use client";

import { usePathname } from "next/navigation";
import { tabFor } from "@/lib/tabs";

/**
 * Wraps every signed-in page: gives it its tab's signature colour (buttons, links, highlights all follow it) and a
 * short staggered entrance when the student arrives on the page. A refresh of the same page does not replay it.
 */
export function TabStage({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} data-tab={tabFor(pathname)} className="page-stage">
      {children}
    </div>
  );
}
