import type { CSSProperties } from "react";

export type SceneKind = "reading" | "shelves" | "desk" | "window" | "lounge";

/**
 * A hand-drawn library illustration used as a banner backdrop. It is pure SVG (no network, no licence
 * questions) and colours come from the --scene-* tokens, which the app layout switches by time of day.
 * Decorative only, so it is hidden from assistive tech.
 */
const SPINES = [
  ["#e07a5f", 46], ["#f2cc8f", 58], ["#81b29a", 40], ["#3d405b", 62], ["#f4a261", 50], ["#8ecae6", 44],
  ["#b392ac", 56], ["#e5989b", 48], ["#6d9dc5", 60], ["#c9ada7", 42], ["#9bc53d", 54], ["#fca311", 46],
] as const;

function Shelf({ x, y, count, seed = 0 }: { x: number; y: number; count: number; seed?: number }) {
  let cx = x;
  const out = [];
  for (let i = 0; i < count; i++) {
    const [fill, h] = SPINES[(i + seed) % SPINES.length];
    const w = 11 + ((i * 5 + seed * 3) % 9);
    out.push(
      <g key={i} className="scene-book">
        <rect x={cx} y={y - h} width={w} height={h} rx={2} fill={fill} />
        <rect x={cx + 2} y={y - h + 7} width={w - 4} height={2.2} rx={1} fill="#fff" opacity={0.45} />
      </g>
    );
    cx += w + 1.5;
  }
  return <>{out}</>;
}

export function LibraryScene({ kind, className, style }: { kind: SceneKind; className?: string; style?: CSSProperties }) {
  return (
    <svg
      viewBox="0 0 800 220"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      focusable="false"
      className={className}
      style={style}
    >
      <defs>
        <linearGradient id={`sky-${kind}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--scene-sky-top)" />
          <stop offset="1" stopColor="var(--scene-sky-bottom)" />
        </linearGradient>
        <radialGradient id={`lamp-${kind}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--scene-glow)" stopOpacity="0.85" />
          <stop offset="1" stopColor="var(--scene-glow)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`rays-${kind}`} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--scene-ray)" stopOpacity="0.5" />
          <stop offset="1" stopColor="var(--scene-ray)" stopOpacity="0" />
        </linearGradient>
        <filter id={`dof-${kind}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <clipPath id={`win-${kind}`}>
          <path d="M0 70a38 38 0 0 1 76 0v70H0z" transform="translate(0 0)" />
        </clipPath>
      </defs>

      {/* depth layers: far (wall, windows) → middle (furniture) → near (dust), shifted by the cursor */}
      <g className="scene-l1">
      {/* back wall */}
      <rect x="-30" y="-10" width="860" height="240" fill="var(--scene-wall)" />
      <rect x="-30" y="176" width="860" height="54" fill="var(--scene-floor)" />

      {/* arched windows with the sky outside */}
      {[(kind === "window" ? 80 : 560), (kind === "window" ? 250 : 650)].map((wx, i) => (
        <g key={wx} transform={`translate(${wx} 22)`}>
          <g clipPath={`url(#win-${kind})`}>
            <rect width="76" height="140" fill={`url(#sky-${kind})`} />
            <circle cx="52" cy="38" r="11" fill="var(--scene-orb)" className={i === 0 ? "scene-orb" : undefined} />
            <ellipse cx="22" cy="60" rx="20" ry="7" fill="#fff" opacity="0.55" className="scene-cloud" />
            {(
              <g className="scene-rain" stroke="#cfe3f5" strokeWidth="1.6" strokeLinecap="round" opacity="0.85">
                {Array.from({ length: 9 }).map((_, d) => (
                  <line key={d} x1={8 + d * 8} y1={-10} x2={4 + d * 8} y2={2} className="scene-drop" style={{ animationDelay: `${(d % 5) * 0.22}s` }} />
                ))}
              </g>
            )}
          </g>
          <path d="M0 70a38 38 0 0 1 76 0v70H0z" fill="none" stroke="var(--scene-frame)" strokeWidth="5" />
          <path d="M38 32v108M0 88h76" stroke="var(--scene-frame)" strokeWidth="3" />
        </g>
      ))}

      </g>
      <g className="scene-l2">
      {/* bookshelves */}
      {(kind === "shelves" || kind === "reading" || kind === "lounge" || kind === "desk") && (
        <g>
          <rect x={kind === "shelves" ? 20 : 24} y="20" width={kind === "shelves" ? 520 : 250} height="156" rx="4" fill="var(--scene-wood)" />
          {[70, 122, 174].map((sy) => (
            <g key={sy}>
              <Shelf x={32} y={sy - 3} count={kind === "shelves" ? 20 : 9} seed={sy} />
              <rect x={kind === "shelves" ? 20 : 24} y={sy - 3} width={kind === "shelves" ? 520 : 250} height="6" fill="var(--scene-wood-dark)" />
            </g>
          ))}
        </g>
      )}

      {/* ladder on the shelves scene */}
      {kind === "shelves" && (
        <g stroke="var(--scene-wood-dark)" strokeWidth="5" strokeLinecap="round">
          <line x1="470" y1="26" x2="440" y2="178" />
          <line x1="500" y1="26" x2="480" y2="178" />
          {[56, 88, 120, 152].map((ly) => <line key={ly} x1={474 - (ly - 26) * 0.19} y1={ly} x2={502 - (ly - 26) * 0.14} y2={ly} strokeWidth="4" />)}
        </g>
      )}

      {/* reading lamp with a warm glow */}
      {(kind === "reading" || kind === "desk" || kind === "lounge" || kind === "window") && (
        <g transform={kind === "reading" ? "translate(360 0)" : kind === "window" ? "translate(560 0)" : "translate(340 0)"}>
          <ellipse cx="40" cy="100" rx="90" ry="80" fill={`url(#lamp-${kind})`} className="scene-glow" />
          <path d="M40 176v-70" stroke="var(--scene-wood-dark)" strokeWidth="5" strokeLinecap="round" />
          <path d="M14 106h52l-9-30H23z" fill="var(--scene-lamp)" />
          <rect x="22" y="174" width="36" height="6" rx="3" fill="var(--scene-wood-dark)" />
        </g>
      )}

      {/* desk, open book, mug */}
      {(kind === "desk" || kind === "reading" || kind === "window") && (
        <g transform={kind === "window" ? "translate(330 0)" : "translate(470 0)"}>
          <rect x="0" y="168" width="250" height="12" rx="3" fill="var(--scene-wood)" />
          <rect x="14" y="180" width="8" height="40" fill="var(--scene-wood-dark)" />
          <rect x="228" y="180" width="8" height="40" fill="var(--scene-wood-dark)" />
          <path d="M60 168c14-12 30-12 40-4 10-8 26-8 40 4z" fill="#fff" stroke="var(--scene-wood-dark)" strokeWidth="2" />
          <path d="M100 164v4" stroke="var(--scene-wood-dark)" strokeWidth="2" />
          <g transform="translate(170 142)">
            <rect width="22" height="24" rx="5" fill="var(--scene-mug)" />
            <path d="M22 6h4a5 5 0 0 1 0 12h-4" fill="none" stroke="var(--scene-mug)" strokeWidth="3" />
            <path d="M6 -4c-3 3 3 4 0 8M13 -4c-3 3 3 4 0 8" stroke="#fff" strokeWidth="1.6" fill="none" opacity="0.7" className="scene-steam" />
          </g>
        </g>
      )}

      {/* plant */}
      {(kind === "lounge" || kind === "shelves" || kind === "reading") && (
        <g transform={kind === "shelves" ? "translate(600 0)" : "translate(700 0)"}>
          <path d="M20 150h38l-5 28H25z" fill="var(--scene-pot)" />
          <path d="M39 150c-18-6-22-26-20-44 16 6 22 24 20 44zM39 150c14-8 22-24 18-44-14 8-20 26-18 44z" fill="var(--scene-leaf)" />
          <path d="M39 150c-2-24 2-46 8-62 8 16 6 40-8 62z" fill="var(--scene-leaf-dark)" />
        </g>
      )}

      {/* armchair for the lounge */}
      {kind === "lounge" && (
        <g transform="translate(470 0)">
          <rect x="20" y="118" width="120" height="58" rx="18" fill="var(--scene-chair)" />
          <rect x="4" y="136" width="32" height="42" rx="12" fill="var(--scene-chair)" />
          <rect x="124" y="136" width="32" height="42" rx="12" fill="var(--scene-chair)" />
          <rect x="14" y="176" width="10" height="12" rx="3" fill="var(--scene-wood-dark)" />
          <rect x="136" y="176" width="10" height="12" rx="3" fill="var(--scene-wood-dark)" />
        </g>
      )}

      {/* light rays from the windows: sun by day, moon by night */}
      <g className="scene-ray" style={{ mixBlendMode: "screen" }}>
        {(kind === "window" ? [80, 250] : [560, 650]).map((wx) => (
          <polygon key={wx} points={`${wx + 6},56 ${wx + 70},56 ${wx - 70},200 ${wx - 170},200`} fill={`url(#rays-${kind})`} />
        ))}
      </g>
      </g>
      <g className="scene-l3">
      {/* near foreground, deliberately out of focus */}
      <g filter={`url(#dof-${kind})`} opacity="0.55">
        <g transform="translate(716 -14)">
          <path d="M40 0c-26 14-34 40-30 70 28-8 40-34 30-70z" fill="var(--scene-leaf-dark)" />
          <path d="M70 0c-6 26 4 48 26 62 10-28 2-50-26-62z" fill="var(--scene-leaf)" />
        </g>
        <g transform="translate(-16 176)">
          <path d="M10 60c4-30 22-50 52-58 4 30-14 52-52 58z" fill="var(--scene-leaf)" />
          <path d="M50 62c12-24 36-34 62-30-10 26-30 38-62 30z" fill="var(--scene-leaf-dark)" />
        </g>
      </g>

      {/* floating dust motes in the lamp light */}
      {[...Array(7)].map((_, i) => (
        <circle key={i} cx={380 + i * 26} cy={60 + ((i * 37) % 80)} r="1.6" fill="var(--scene-glow)" opacity="0.7" className="scene-mote" style={{ animationDelay: `${i * 0.7}s` }} />
      ))}
      </g>
    </svg>
  );
}
