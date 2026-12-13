import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Keyboard focus is a highlighter outline everywhere. */
export const focus = "focus-hl outline-none";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** paper: the default action on the counter. stamp: the one action that signs something. line: secondary. */
  variant?: "paper" | "stamp" | "line";
  size?: "md" | "lg";
  loading?: boolean;
};

export const buttonClass = (variant: ButtonProps["variant"] = "paper", size: ButtonProps["size"] = "md") =>
  cn(
    "inline-flex items-center justify-center gap-2 rounded-[3px] font-semibold whitespace-nowrap transition-[background-color,transform] duration-100 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55",
    focus,
    size === "md" && "h-11 px-4 text-[15px]",
    size === "lg" && "h-14 px-6 text-lg",
    variant === "paper" && "bg-paper text-ink hover:bg-white",
    variant === "stamp" && "bg-stamp text-white hover:bg-[#c01f19]",
    variant === "line" && "border-2 border-field-ink/70 text-field-ink hover:bg-field-deep",
  );

export function Button({ variant = "paper", size = "md", loading, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button {...rest} disabled={disabled || loading} aria-busy={loading || undefined} className={cn(buttonClass(variant, size), className)}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/** Thermal paper with perforated edges. Everything with numbers on it is printed on paper. `outer` sizes and places
 * the slip (the shadow lives on it, since the perforation mask would cut a shadow on the paper itself). */
export function Paper({ className, outer, lift = true, ...rest }: HTMLAttributes<HTMLDivElement> & { lift?: boolean; outer?: string }) {
  return (
    <div className={cn(lift && "paper-lift", outer)}>
      <div {...rest} className={cn("paper", className)} />
    </div>
  );
}

/** A line item: label, dotted leader, amount. */
export function Line({ label, value, valueClass, strong, href, onIntent }: { label: ReactNode; value: ReactNode; valueClass?: string; strong?: boolean; href?: string; onIntent?: () => void }) {
  const inner = (
    <>
      <span className="min-w-0 truncate">{label}</span>
      <span className="leader" aria-hidden />
      <span className={cn("shrink-0 text-right", valueClass)}>{value}</span>
    </>
  );
  const cls = cn("flex items-baseline gap-2", strong && "text-lg font-bold");
  return href ? (
    <Link href={href} onPointerEnter={onIntent} onFocus={onIntent} className={cn(cls, "rounded-[2px] hover:bg-highlight/60", focus)}>{inner}</Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

/** A printed rule across the paper. */
export const Rule = ({ double }: { double?: boolean }) => (
  <div aria-hidden className={cn("my-3 border-t-2 border-dashed border-ink/30", double && "border-double border-t-4 border-solid border-ink/60")} />
);

/** A rubber stamp. */
export function Stamp({ children, tilt = -10, className, animate }: { children: ReactNode; tilt?: number; className?: string; animate?: boolean }) {
  return (
    <span
      className={cn("stamp pointer-events-none inline-block px-3 py-1 text-3xl leading-none uppercase select-none", animate && "stamping", className)}
      style={{ transform: `rotate(${tilt}deg)`, ["--tilt" as string]: `${tilt}deg` }}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className, paper }: { className?: string; paper?: boolean }) {
  return <div aria-hidden className={cn("animate-pulse motion-reduce:animate-none", paper ? "bg-paper/70" : "rounded-[3px] bg-white/12", className)} />;
}

/** On the counter: a notice about emptiness or failure, with the next step. */
export function Notice({ title, body, action, tone = "plain", className }: { title: string; body?: ReactNode; action?: ReactNode; tone?: "plain" | "error"; className?: string }) {
  return (
    <div role={tone === "error" ? "alert" : undefined} className={cn("border-l-4 py-1 pl-4", tone === "error" ? "border-field-loss" : "border-field-ink/60", className)}>
      <p className="text-lg font-semibold">{title}</p>
      {body && <div className="mt-1 max-w-xl text-field-soft">{body}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorNotice({ title = "This did not load", body, onRetry }: { title?: string; body?: string; onRetry?: () => void }) {
  return <Notice tone="error" title={title} body={body} action={onRetry && <Button variant="line" onClick={onRetry}>Try again</Button>} />;
}

/** "Data by CoinGecko API": required wherever CoinGecko data is shown. */
export function Attribution({ className, onPaper }: { className?: string; onPaper?: boolean }) {
  return (
    <p className={cn("text-sm", onPaper ? "text-fade" : "text-field-soft", className)}>
      Data by{" "}
      <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer" className={cn("underline underline-offset-4", onPaper ? "hover:text-ink" : "hover:text-field-ink", focus)}>
        CoinGecko API
      </a>
    </p>
  );
}

export type { HTMLAttributes };
