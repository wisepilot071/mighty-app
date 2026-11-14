import clsx from "clsx";

/**
 * Nesty, the StudyNest owl. Drawn here as flat shapes, so it stays crisp at any size and needs no image file.
 * The eyes blink every few seconds (see .owl-eye in globals.css).
 */
export function Owl({ size = 64, className, label }: { size?: number; className?: string; label?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      className={clsx("shrink-0", className)}
    >
      {/* ear tufts */}
      <path d="M24 38 L17 10 L47 27 Z" fill="#e59a00" />
      <path d="M96 38 L103 10 L73 27 Z" fill="#e59a00" />
      {/* wings */}
      <path d="M20 66 C6 86 14 104 32 112 C36 92 30 78 20 66 Z" fill="#e59a00" />
      <path d="M100 66 C114 86 106 104 88 112 C84 92 90 78 100 66 Z" fill="#e59a00" />
      {/* body and belly */}
      <ellipse cx="60" cy="68" rx="42" ry="44" fill="#ffb800" />
      <ellipse cx="60" cy="86" rx="27" ry="27" fill="#ffe29a" />
      <path d="M46 80 q4 7 8 0 M58 80 q4 7 8 0 M52 92 q4 7 8 0 M64 92 q4 7 8 0 M40 92 q4 7 8 0 M70 80 q4 7 8 0" fill="none" stroke="#f0b13c" strokeWidth="2.6" strokeLinecap="round" />
      {/* eyes */}
      <circle cx="43" cy="52" r="17" fill="#fff" stroke="#1060c9" strokeWidth="4" />
      <circle cx="77" cy="52" r="17" fill="#fff" stroke="#1060c9" strokeWidth="4" />
      <g className="owl-eye">
        <circle cx="45" cy="54" r="8" fill="#1b2b5c" />
        <circle cx="75" cy="54" r="8" fill="#1b2b5c" />
        <circle cx="48" cy="51" r="2.8" fill="#fff" />
        <circle cx="78" cy="51" r="2.8" fill="#fff" />
      </g>
      {/* beak and feet */}
      <path d="M53 64 L67 64 L60 76 Z" fill="#f26a3d" />
      <path d="M44 109 h10 M66 109 h10" stroke="#f26a3d" strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  );
}
