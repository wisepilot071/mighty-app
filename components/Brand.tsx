import clsx from "clsx";
import { Owl } from "./Owl";

export const APP_NAME = "StudyNest";
export const MASCOT_NAME = "Nesty";

export function Brand({ size = 32, className, showName = true, tone = "default" }: { size?: number; className?: string; showName?: boolean; tone?: "default" | "light" }) {
  return (
    <span className={clsx("inline-flex items-center gap-2.5", className)}>
      <Owl size={size} />
      {showName && (
        <span className={clsx("text-h3 font-extrabold tracking-tight", tone === "light" ? "text-white" : "text-ocean-ink dark:text-fg")} style={{ fontFamily: "var(--font-display)" }}>
          {APP_NAME}
        </span>
      )}
    </span>
  );
}
