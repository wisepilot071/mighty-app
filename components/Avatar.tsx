import clsx from "clsx";
import { avatarSrc } from "@/lib/avatar";

export function Avatar({
  slug,
  name,
  avatar,
  size = 40,
  className,
  ring = false,
}: {
  slug: string;
  name: string;
  avatar?: string | null;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const src = avatarSrc(slug, avatar);
  const style = { width: size, height: size };
  if (!src) {
    return (
      <span style={style} className={clsx("inline-flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent", className)} aria-label={name}>
        {name.charAt(0)}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- user-uploaded data URLs can't go through next/image
  return <img src={src} alt={name} style={style} className={clsx("shrink-0 rounded-full object-cover", ring && "ring-2 ring-surface", className)} />;
}
