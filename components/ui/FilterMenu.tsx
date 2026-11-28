"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";

export interface FilterOption<V extends string> {
  value: V | null;
  label: string;
  /** Small leading mark, e.g. a colour dot. */
  icon?: ReactNode;
}

/**
 * One compact filter: a button that shows the current choice and opens a small panel of options.
 * Picking an option closes the panel, so the result list is never pushed out of view.
 * Closes on Escape and on a click outside. On phones the panel spans the nearest positioned ancestor (the filter row),
 * so the caller should make that row `relative`.
 */
export default function FilterMenu<V extends string>({
  title,
  groupLabel,
  options,
  value,
  onChange,
}: {
  /** Short name shown on the button while nothing is chosen ("Level"). */
  title: string;
  /** Accessible name of the option group ("Filter by level"). */
  groupLabel: string;
  options: readonly FilterOption<V>[];
  value: V | null;
  onChange: (value: V | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const active = value !== null;
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="min-w-0 sm:relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={
          "inline-flex min-h-11 w-full items-center justify-between gap-1.5 rounded-full border px-3.5 text-sm font-bold transition " +
          (active
            ? "border-primary bg-primary-soft text-primary"
            : "border-border bg-surface text-text-muted hover:bg-surface-2 hover:text-text")
        }
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {active && current?.icon}
          <span className="truncate">
            {active ? <span className="sr-only">{title}: </span> : null}
            {active ? current?.label : title}
          </span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className={"h-4 w-4 shrink-0 transition-transform duration-200 " + (open ? "rotate-180" : "")}
          fill="currentColor"
        >
          <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
        </svg>
      </button>

      {open && (
        <div
          id={panelId}
          role="group"
          aria-label={groupLabel}
          className="absolute inset-x-0 top-full z-30 mt-2 flex flex-col gap-1 rounded-3xl border border-border bg-surface p-2 shadow-lift sm:inset-x-auto sm:start-0 sm:w-60"
        >
          {options.map((o) => {
            const selected = o.value === value;
            return (
              <button
                key={o.value ?? "all"}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                  buttonRef.current?.focus();
                }}
                className={
                  "flex min-h-11 items-center gap-2 rounded-2xl px-3 text-start text-sm font-bold transition " +
                  (selected ? "bg-primary text-on-primary" : "text-text hover:bg-surface-2")
                }
              >
                {o.icon ?? <span aria-hidden="true" className="h-2.5 w-2.5" />}
                <span className="flex-1">{o.label}</span>
                {selected && <span aria-hidden="true">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
