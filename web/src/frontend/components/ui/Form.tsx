"use client";

import { forwardRef, useId } from "react";

/**
 * Form pieces for the rooms of the palace (ivory lettering, gold focus) and for ivory paper
 * (`tone="light"`). Labels are real <label>s and every field carries its autocomplete hint,
 * so Chrome and Safari fill names, addresses and passwords — and offer to remember them.
 */
type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null; tone?: "dark" | "light"; prefix?: string };

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, hint, error, tone = "dark", prefix, className = "", id, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  const dark = tone === "dark";
  return (
    <div className={className}>
      <label htmlFor={fid} className={`block text-[0.6rem] uppercase tracking-[0.3em] ${dark ? "text-ivory/55" : "text-ink/55"}`}>
        {label}
      </label>
      <div className={`mt-2 flex items-center border-b transition-colors focus-within:border-gold ${error ? "border-[#e88d96]" : dark ? "border-ivory/25" : "border-ink/25"}`}>
        {prefix && <span className={`pr-2 text-[0.95rem] ${dark ? "text-ivory/50" : "text-ink/50"}`}>{prefix}</span>}
        <input
          ref={ref}
          id={fid}
          aria-invalid={!!error}
          aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined}
          className={`min-w-0 flex-1 bg-transparent py-2.5 text-[0.98rem] outline-none ${dark ? "text-ivory placeholder:text-ivory/30" : "text-ink placeholder:text-ink/35"}`}
          {...rest}
        />
      </div>
      {error ? (
        <p id={`${fid}-err`} className={`mt-2 text-[0.78rem] ${dark ? "text-[#f2a7ae]" : "text-ruby"}`}>
          {error}
        </p>
      ) : hint ? (
        <p id={`${fid}-hint`} className={`mt-2 text-[0.72rem] ${dark ? "text-ivory/40" : "text-ink/45"}`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export function Select({ label, error, tone = "dark", className = "", children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string | null; tone?: "dark" | "light" }) {
  const id = useId();
  const dark = tone === "dark";
  return (
    <div className={className}>
      <label htmlFor={id} className={`block text-[0.6rem] uppercase tracking-[0.3em] ${dark ? "text-ivory/55" : "text-ink/55"}`}>
        {label}
      </label>
      <select
        id={id}
        className={`mt-2 w-full cursor-pointer border-b bg-transparent py-2.5 text-[0.98rem] outline-none focus:border-gold ${error ? "border-[#e88d96]" : dark ? "border-ivory/25 text-ivory [&_option]:bg-noir" : "border-ink/25 text-ink"}`}
        {...rest}
      >
        {children}
      </select>
      {error && <p className={`mt-2 text-[0.78rem] ${dark ? "text-[#f2a7ae]" : "text-ruby"}`}>{error}</p>}
    </div>
  );
}

/** The gold button (primary) and the outlined one (secondary). */
export function Button({ variant = "gold", busy, children, className = "", disabled, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "gold" | "line" | "ink" | "ghost"; busy?: boolean }) {
  const look =
    variant === "gold"
      ? "bg-gold-light text-noir hover:bg-ivory"
      : variant === "ink"
        ? "bg-noir text-ivory hover:bg-emerald"
        : variant === "line"
          ? "border border-current/30 hover:border-current"
          : "hover:text-gold-light";
  return (
    <button
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`relative inline-flex items-center justify-center gap-3 px-7 py-3.5 text-[0.68rem] uppercase tracking-[0.34em] transition duration-500 disabled:cursor-not-allowed disabled:opacity-50 ${look} ${className}`}
      {...rest}
    >
      {busy && <span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}

/** A soft notice: what went wrong, or what just happened. */
export function Notice({ kind = "error", children, tone = "dark" }: { kind?: "error" | "ok" | "info"; children: React.ReactNode; tone?: "dark" | "light" }) {
  const dark = tone === "dark";
  const c =
    kind === "error"
      ? dark
        ? "border-[#e88d96]/40 text-[#f2c1c6]"
        : "border-ruby/30 text-ruby"
      : kind === "ok"
        ? dark
          ? "border-gold/40 text-gold-light"
          : "border-emerald/30 text-emerald"
        : dark
          ? "border-ivory/20 text-ivory/75"
          : "border-ink/15 text-ink/70";
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`border-l-2 py-1.5 pl-4 text-[0.85rem] leading-relaxed ${c}`}>
      {children}
    </p>
  );
}
