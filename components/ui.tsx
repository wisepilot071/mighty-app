import clsx from "clsx";
import { LibraryScene, type SceneKind } from "./scene/LibraryScene";
import { SceneBanner } from "./scene/SceneBanner";
import { Loader2, type LucideIcon } from "lucide-react";
import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

/* ── Button ─────────────────────────────────────────────── */
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const BUTTON_BASE =
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,color,border-color,filter,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: "book-texture bg-accent text-on-accent shadow-[0_6px_18px_color-mix(in_srgb,var(--accent)_30%,transparent)] hover:-translate-y-px hover:brightness-110",
  secondary: "border border-border-strong bg-surface text-fg hover:bg-sunken",
  ghost: "text-fg-2 hover:bg-sunken hover:text-fg",
  danger: "border border-danger/30 text-danger hover:bg-danger/10",
};

/** The same look as Button, for links and downloads. */
export const linkButtonClass = (variant: ButtonVariant = "primary", size: "sm" | "md" = "md") =>
  clsx(BUTTON_BASE, BUTTON_VARIANT[variant], size === "sm" ? "min-h-9 px-3.5 text-small" : "min-h-11 px-5 text-small md:min-h-10");

export function Button({
  className,
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  children,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "sm" | "md"; loading?: boolean }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(
        BUTTON_BASE,
        BUTTON_VARIANT[variant],
        size === "sm" ? "min-h-9 px-3.5 text-small" : "min-h-11 px-5 text-small md:min-h-10",
        className
      )}
      {...props}
    >
      {loading && <Loader2 size={14} className="animate-spin-fast" aria-hidden />}
      {children}
    </button>
  );
}

/** Icon-only button. `label` is both the accessible name and the hover tooltip. */
export function IconButton({
  label,
  icon: Icon,
  className,
  tone = "default",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { label: string; icon: LucideIcon; tone?: "default" | "danger" }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-fg-3 transition-colors duration-150 disabled:opacity-50 md:size-9",
        tone === "danger" ? "hover:bg-danger/10 hover:text-danger" : "hover:bg-sunken hover:text-fg",
        className
      )}
      {...props}
    >
      <Icon size={16} aria-hidden />
    </button>
  );
}

/* ── Card ───────────────────────────────────────────────── */
export function Card({
  children,
  className,
  variant = "default",
  padding = "md",
  ...props
}: HTMLAttributes<HTMLDivElement> & { variant?: "default" | "flat" | "accent" | "interactive"; padding?: "none" | "sm" | "md" | "lg" }) {
  return (
    <div
      className={clsx(
        "rounded-[var(--radius-card)] border",
        padding === "lg" && "rounded-[var(--radius-tile)]",
        variant === "default" && "border-border bg-surface shadow-1",
        variant === "flat" && "border-border bg-transparent",
        variant === "accent" && "border-accent/25 bg-accent-soft",
        variant === "interactive" &&
          "border-border bg-surface shadow-1 transition-[border-color,background-color] duration-150 hover:border-border-strong hover:bg-elevated",
        padding === "sm" && "p-3",
        padding === "md" && "p-4",
        padding === "lg" && "p-5 md:p-6",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/* ── Badges ─────────────────────────────────────────────── */
type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";
const TONE: Record<Tone, string> = {
  neutral: "bg-sunken text-fg-2",
  accent: "bg-accent-soft text-accent",
  success: "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-success",
  warning: "bg-[color-mix(in_srgb,var(--warning)_15%,transparent)] text-warning",
  danger: "bg-[color-mix(in_srgb,var(--danger)_13%,transparent)] text-danger",
  info: "bg-[color-mix(in_srgb,var(--info)_14%,transparent)] text-info",
};

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-medium", TONE[tone], className)}>
      {children}
    </span>
  );
}

const PRIORITY: Record<string, { tone: Tone; label: string }> = {
  P0: { tone: "danger", label: "Critical" },
  P1: { tone: "warning", label: "High" },
  P2: { tone: "neutral", label: "Normal" },
  P3: { tone: "info", label: "Maintenance" },
};

/** Priority is always spelled out so it never relies on colour alone. */
export function PriorityBadge({ priority, short = false }: { priority: string; short?: boolean }) {
  const p = PRIORITY[priority] ?? PRIORITY.P2;
  return (
    <Badge tone={p.tone}>
      <span className="text-meta">{priority}</span>
      {!short && <span className="hidden sm:inline">{p.label}</span>}
    </Badge>
  );
}

/* ── Progress ───────────────────────────────────────────── */
export function ProgressBar({
  value,
  className,
  color,
  label,
}: {
  value: number;
  className?: string;
  color?: string;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={clsx("h-1.5 w-full overflow-hidden rounded-full bg-sunken", className)}
    >
      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
}

/* ── Headers ────────────────────────────────────────────── */
const SCENE_BY_TITLE: Record<string, SceneKind> = {
  Subjects: "shelves",
  Memory: "shelves",
  Plan: "desk",
  Tasks: "desk",
  Calendar: "window",
  Duo: "lounge",
  "Study together": "lounge",
  Growth: "reading",
  Notes: "desk",
  Settings: "lounge",
};

/** Page title on a library-scene banner. The scene follows the time of day (set by the app layout). */
export function PageHeader({ title, description, actions, emoji, scene }: { title: string; description?: ReactNode; actions?: ReactNode; emoji?: string; scene?: SceneKind }) {
  return (
    <SceneBanner className="animate-tile mb-6 flex min-h-32 items-center justify-between gap-3 px-5 py-6 text-[var(--scene-ink)] md:min-h-36 md:px-8">
      <LibraryScene kind={scene ?? SCENE_BY_TITLE[title] ?? "reading"} className="scene-art" />
      <div className="min-w-0">
        <h1 className="text-display">{title}{emoji && <span className="animate-bob ml-2 inline-block" aria-hidden>{emoji}</span>}</h1>
        {description && <p className="mt-1.5 max-w-md text-small opacity-80">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </SceneBanner>
  );
}

export function SectionHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-h3 text-fg">{title}</h2>
        {description && <p className="mt-0.5 text-caption text-fg-3">{description}</p>}
      </div>
      {action && <div className="shrink-0 text-small">{action}</div>}
    </div>
  );
}

/* ── States ─────────────────────────────────────────────── */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx("flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-border-strong px-6 py-10 text-center", className)}>
      {Icon && (
        <span className="mb-3 flex size-10 items-center justify-center rounded-full bg-sunken text-fg-2">
          <Icon size={18} aria-hidden />
        </span>
      )}
      <p className="text-h3 text-fg">{title}</p>
      {description && <p className="mt-1 max-w-xs text-small text-fg-2">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={clsx("animate-pulse rounded-md bg-sunken", className)} />;
}

export function InlineError({ title = "Something went wrong", children, onRetry }: { title?: string; children?: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start justify-between gap-3 rounded-[var(--radius-card)] border border-danger/30 bg-danger/5 p-3">
      <div>
        <p className="text-small font-medium text-danger">{title}</p>
        {children && <p className="mt-0.5 text-caption text-fg-2">{children}</p>}
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/* ── Forms ──────────────────────────────────────────────── */
const CONTROL =
  "min-h-11 w-full rounded-[var(--radius-control)] border border-border-strong bg-surface px-3 text-body text-fg placeholder:text-fg-3 transition-colors duration-150 hover:border-fg-3 focus:border-accent aria-[invalid=true]:border-danger disabled:opacity-60 md:min-h-10 md:text-small";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  optional,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline gap-1.5 text-small font-medium text-fg">
        {label}
        {required && <span className="text-danger" aria-hidden>*</span>}
        {optional && <span className="text-caption font-normal text-fg-3">Optional</span>}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1.5 text-caption text-danger">{error}</p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="mt-1.5 text-caption text-fg-3">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={clsx(CONTROL, className)} {...props} />;
}
export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={clsx(CONTROL, "pr-8", className)} {...props}>
      {children}
    </select>
  );
}
export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={clsx(CONTROL, "min-h-20 resize-none py-2.5", className)} {...props} />;
}

/* ── Segmented control ──────────────────────────────────── */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-sunken p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "min-h-9 rounded-full px-3.5 text-small font-medium transition-all duration-200 md:min-h-8",
            value === o.value ? "bg-surface text-fg shadow-1" : "text-fg-2 hover:text-fg"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ── Metric ─────────────────────────────────────────────── */
export function Metric({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div>
      <p className="text-caption text-fg-3">{label}</p>
      <p className="font-display text-h1 tabular leading-tight text-fg" style={{ fontFamily: "var(--font-display)" }}>{value}</p>
      {hint && <p className="text-caption text-fg-3">{hint}</p>}
    </div>
  );
}

/* ── Pastel tile ────────────────────────────────────────── */
export type TileTone = "mint" | "pink" | "yellow" | "lilac" | "peach" | "ink" | "hero";
const TILE_CYCLE: TileTone[] = ["mint", "pink", "yellow", "lilac", "peach"];
export const tileTone = (i: number): TileTone => TILE_CYCLE[i % TILE_CYCLE.length];

export function Tile({ tone = "mint", lift = false, className, children, ...props }: HTMLAttributes<HTMLDivElement> & { tone?: TileTone; lift?: boolean }) {
  return (
    <div className={clsx("tile", `tile-${tone}`, lift && "tile-lift", className)} {...props}>
      {children}
    </div>
  );
}

/** The small round arrow that sits on tiles. It spins a quarter-turn on hover. */
export function ArrowButton({ className }: { className?: string }) {
  return (
    <span aria-hidden className={clsx("arrow-btn flex size-10 items-center justify-center rounded-full bg-white/90 text-[#1a2230]", className)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg>
    </span>
  );
}
