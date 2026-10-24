"use client";

import { Loader2 } from "lucide-react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-line bg-panel ${className}`}>
      {children}
    </div>
  );
}

export function CardHead({
  title,
  right,
  sub,
}: {
  title: ReactNode;
  right?: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line px-4 py-3">
      <div>
        <h2 className="text-sm font-semibold tracking-tight text-ink">{title}</h2>
        {sub ? <p className="mt-0.5 text-xs text-ink2">{sub}</p> : null}
      </div>
      {right}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md";
  loading?: boolean;
};

export function Button({
  variant = "outline",
  size = "md",
  loading,
  className = "",
  children,
  disabled,
  ...rest
}: BtnProps) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
  const sizes = size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm";
  const variants = {
    primary: "bg-accent text-zinc-950 hover:brightness-110",
    ghost: "text-ink2 hover:bg-panel2 hover:text-ink",
    outline: "border border-line bg-panel2 text-ink hover:border-line2 hover:bg-line",
    danger: "border border-down2 bg-down/10 text-down hover:bg-down/20",
  }[variant];
  return (
    <button
      className={`${base} ${sizes} ${variants} ${className}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
      {children}
    </button>
  );
}

export function Input({
  className = "",
  ...rest
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full rounded-lg border border-line bg-panel2 px-2.5 py-1.5 text-sm text-ink placeholder:text-ink3 disabled:opacity-50 ${className}`}
      {...rest}
    />
  );
}

export function Select({
  className = "",
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`w-full appearance-none rounded-lg border border-line bg-panel2 px-2.5 py-1.5 text-sm text-ink disabled:opacity-50 ${className}`}
      {...rest}
    >
      {children}
    </select>
  );
}

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-ink2">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-ink3">{hint}</span> : null}
    </label>
  );
}

export function Stat({
  label,
  value,
  sub,
  valueClass = "",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  valueClass?: string;
}) {
  return (
    <div>
      <div className="text-xs text-ink2">{label}</div>
      <div className={`num mt-1 text-lg font-semibold tracking-tight ${valueClass}`}>
        {value}
      </div>
      {sub ? <div className="num mt-0.5 text-xs text-ink3">{sub}</div> : null}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "up" | "down" | "accent";
}) {
  const tones = {
    neutral: "border-line text-ink2",
    up: "border-up2 text-up",
    down: "border-down2 text-down",
    accent: "border-accent2 text-accent",
  }[tone];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${tones}`}
    >
      {children}
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-ink2">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label ?? "Memuat…"}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-panel2 ${className}`} />;
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <div className="text-sm font-medium text-ink">{title}</div>
      {hint ? <div className="max-w-md text-xs leading-relaxed text-ink2">{hint}</div> : null}
      {action}
    </div>
  );
}

export function Notice({
  tone = "warn",
  children,
}: {
  tone?: "warn" | "info" | "error";
  children: ReactNode;
}) {
  const tones = {
    warn: "border-accent2 bg-accent/5 text-amber-200/90",
    info: "border-line bg-panel2 text-ink2",
    error: "border-down2 bg-down/5 text-down",
  }[tone];
  return (
    <div className={`rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed ${tones}`}>
      {children}
    </div>
  );
}
