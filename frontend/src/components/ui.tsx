import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { BackIcon, CheckIcon, CloseIcon } from "./icons.tsx";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

// ------------------------------------------------------------------ buttons

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "outline" | "ghost" | "destructive";
  size?: "md" | "lg" | "sm";
  loading?: boolean;
  block?: boolean;
};

export function Button({ variant = "primary", size = "md", loading, block, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 font-medium transition-[background-color,color,transform] select-none",
        "active:translate-y-px disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2",
        size === "lg" && "h-13 px-6 text-[15px]",
        size === "md" && "h-11 px-4 text-sm",
        size === "sm" && "h-8 px-3 text-xs",
        variant === "primary" && "bg-primary text-primary-foreground hover:bg-primary/90",
        variant === "outline" && "border border-foreground bg-transparent text-foreground hover:bg-foreground/8",
        variant === "ghost" && "bg-transparent text-foreground hover:bg-foreground/8",
        variant === "destructive" && "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        block && "w-full",
        className,
      )}
    >
      {loading ? <Spinner /> : children}
    </button>
  );
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex size-11 shrink-0 items-center justify-center text-foreground hover:bg-foreground/8 active:translate-y-px disabled:opacity-40",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex gap-1", className)} role="status" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 bg-current animate-blink" style={{ animationDelay: `${i * 0.2}s` }} />
      ))}
    </span>
  );
}

// ------------------------------------------------------------------ layout

/** A quiet sentence-case label above a value or heading. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("text-[13px] font-medium text-muted-foreground", className)}>{children}</p>;
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={cx(
        "block w-full border border-border bg-card p-4 text-left text-card-foreground",
        onClick && "transition-colors hover:border-foreground active:translate-y-px",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** Large-title page header, iOS-style, set in the theme's serif. */
export function PageHeader({
  eyebrow,
  title,
  onBack,
  action,
}: {
  eyebrow?: string;
  title: ReactNode;
  onBack?: () => void;
  action?: ReactNode;
}) {
  return (
    <header className="px-5 pt-4 pb-5">
      <div className="flex h-11 items-center justify-between -mx-3">
        {onBack ? (
          <IconButton label="Back" onClick={onBack}>
            <BackIcon />
          </IconButton>
        ) : (
          <span />
        )}
        {action}
      </div>
      {eyebrow && <Eyebrow className="mt-2">{eyebrow}</Eyebrow>}
      <h1 className="mt-1.5 font-serif text-[34px] leading-[1.05] tracking-tight">{title}</h1>
    </header>
  );
}

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("px-5", className)}>
      <div className="mb-2 flex items-end justify-between border-b border-foreground pb-1.5">
        <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Stat({ label, value, unit, hint }: { label: string; value: ReactNode; unit?: string; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <Eyebrow>{label}</Eyebrow>
      <p className="mt-1 font-mono text-2xl tabular leading-none">
        {value}
        {unit && <span className="ml-1 text-sm text-muted-foreground">{unit}</span>}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "eat" | "fast" | "info" | "warn" | "solid" }) {
  return (
    <span
      className={cx(
        "inline-flex h-5 items-center gap-1 px-1.5 text-xs font-medium",
        tone === "neutral" && "border border-border text-muted-foreground",
        tone === "solid" && "bg-primary text-primary-foreground",
        tone === "eat" && "bg-chart-1/15 text-chart-1",
        tone === "fast" && "bg-chart-3/15 text-chart-3",
        tone === "info" && "bg-chart-2/15 text-chart-2",
        tone === "warn" && "bg-destructive/12 text-destructive",
      )}
    >
      {children}
    </span>
  );
}

export function Notice({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "warn" | "error" }) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cx(
        "border-l-2 px-3 py-2 text-sm leading-snug",
        tone === "neutral" && "border-foreground bg-foreground/5",
        tone === "warn" && "border-chart-3 bg-chart-3/10",
        tone === "error" && "border-destructive bg-destructive/10 text-foreground",
      )}
    >
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ form

export function Field({
  label,
  hint,
  suffix,
  error,
  className,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; suffix?: string; error?: string | null }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="text-[13px] font-medium text-muted-foreground">
        {label}
      </label>
      <div className={cx("mt-1.5 flex items-center border-b bg-transparent", error ? "border-destructive" : "border-foreground")}>
        <input
          id={id}
          {...input}
          className="h-11 w-full min-w-0 bg-transparent text-lg outline-none placeholder:text-muted-foreground/60 tabular"
        />
        {suffix && <span className="pl-2 font-mono text-sm text-muted-foreground">{suffix}</span>}
      </div>
      {(error || hint) && <p className={cx("mt-1 text-xs", error ? "text-destructive" : "text-muted-foreground")}>{error || hint}</p>}
    </div>
  );
}

export function CheckRow({
  checked,
  onChange,
  title,
  description,
  locked,
}: {
  checked: boolean;
  onChange?: (value: boolean) => void;
  title: string;
  description?: string;
  locked?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-disabled={locked}
      onClick={() => !locked && onChange?.(!checked)}
      className={cx(
        "flex w-full items-start gap-3 border p-4 text-left transition-colors",
        checked ? "border-foreground bg-card" : "border-border bg-transparent",
        !locked && "active:translate-y-px",
      )}
    >
      <span
        className={cx(
          "mt-0.5 flex size-5 shrink-0 items-center justify-center border",
          checked ? "border-primary bg-primary text-primary-foreground" : "border-foreground",
        )}
      >
        {checked && <CheckIcon size={14} strokeWidth={2.5} />}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-medium">
          {title}
          {locked && <Badge>Always on</Badge>}
        </span>
        {description && <span className="mt-0.5 block text-sm text-muted-foreground">{description}</span>}
      </span>
    </button>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid border border-foreground" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((option, i) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cx(
            "h-10 text-sm font-medium transition-colors",
            i > 0 && "border-l border-foreground",
            value === option.value ? "bg-primary text-primary-foreground" : "hover:bg-foreground/8",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ overlays

/** Bottom sheet, positioned inside the phone frame rather than the browser window. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const root = document.getElementById("overlay-root");
  if (!open || !root) return null;
  return createPortal(
    <div className="pointer-events-auto absolute inset-0 z-50 flex flex-col justify-end">
      <button aria-label="Close" className="absolute inset-0 bg-black/40 animate-fade-in" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative max-h-[88%] overflow-x-clip overflow-y-auto no-scrollbar border-t border-foreground bg-background pb-[max(env(safe-area-inset-bottom),20px)] animate-sheet-up"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background px-5 py-2">
          <h2 className="font-serif text-2xl">{title}</h2>
          <IconButton label="Close" onClick={onClose} className="-mr-3">
            <CloseIcon />
          </IconButton>
        </div>
        <div className="px-5 pt-4">{children}</div>
      </div>
    </div>,
    root,
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="border border-dashed border-border px-5 py-8 text-center">
      <p className="font-serif text-xl">{title}</p>
      <p className="mx-auto mt-1 max-w-[30ch] text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
