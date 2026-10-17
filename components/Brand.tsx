import Image from "next/image";
import clsx from "clsx";

export const APP_NAME = "Mighty App";

export function Brand({ size = 32, className, showName = true, tone = "default" }: { size?: number; className?: string; showName?: boolean; tone?: "default" | "light" }) {
  return (
    <span className={clsx("inline-flex items-center gap-2.5", className)}>
      <Image
        src="/logo.jpg"
        alt=""
        width={size}
        height={size}
        priority
        className="shrink-0 rounded-full ring-2 ring-[#ffe14d]"
      />
      {showName && (
        <span className={clsx("text-h3 uppercase tracking-[0.08em]", tone === "light" ? "text-white" : "text-fg")} style={{ fontFamily: "var(--font-display)" }}>
          {APP_NAME}
        </span>
      )}
    </span>
  );
}
