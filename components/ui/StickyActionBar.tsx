"use client";

import { useLayoutEffect, useRef } from "react";
import type { ReactNode, Ref } from "react";
import { useKeyboardOpen } from "./useKeyboardOpen";
import AnnounceHost from "./AnnounceHost";

/**
 * Persistent primary action for quizzes, drills and exams (Check, then Next, then Continue).
 *
 * - Mount it once per page and change `label` / `onAction` instead of unmounting the button, so focus never drops.
 * - While `disabled` the button stays focusable (aria-disabled) and `status` says why ("2/4 answered, missing: 3, 4").
 *   Below sm the status sits on its own line above the controls (one line reserved, clamped to two) so long German
 *   or Persian strings never squeeze the buttons. It is a hint, never a copy of the result: results are announced by
 *   FeedbackRegion only, so there is exactly one live region speaking per answer.
 * - On mobile it is fixed to the bottom and REPLACES the bottom nav (html[data-action-bar] hides it); from lg up it
 *   is sticky inside the content column.
 * - It rides above the on-screen keyboard (see useKeyboardOpen; moved with a transform so it never causes layout). While the keyboard is open and a `toolbar` is given
 *   (e.g. the ä ö ü ß keys) the toolbar shares the single row with the button, so the bar stays one row tall.
 * - Its measured height is published as --action-bar-measured so scroll margins and page padding stay right.
 * - `inline`: the same row, in normal flow instead of fixed (focus-mode practice pages, where the button sits right
 *   under the answer field). Nothing fixed means nothing has to follow the on-screen keyboard. The toolbar is always
 *   shown, the bottom nav and page padding are left alone.
 */
export default function StickyActionBar({
  label,
  onAction,
  disabled = false,
  status,
  statusTone = "hint",
  statusLive = true,
  secondary,
  toolbar,
  trailing,
  inline = false,
  ref,
}: {
  label: ReactNode;
  onAction: () => void;
  disabled?: boolean;
  status?: ReactNode;
  /**
   * "hint" (default): small muted text explaining why the button is disabled. "success" / "danger": the status IS the
   * verdict of the last answer, shown larger. Use that only where the bar status is the page's single live region.
   */
  statusTone?: "hint" | "success" | "danger";
  /** false: plain text, not a live region (for pages whose live region is elsewhere, e.g. the exam's timer warnings). */
  statusLive?: boolean;
  /** Optional low-emphasis controls shown before the button (back link, Reset, Skip, Details...). Never swap them in and out; disable them instead. */
  secondary?: ReactNode;
  /** Optional compact controls shown in the row while the on-screen keyboard is open. */
  toolbar?: ReactNode;
  /** Optional controls after the button (e.g. the Easy grade, so Again, Hard, Good, Easy keep their order). Never swap them in and out. */
  trailing?: ReactNode;
  /** In normal flow under the content instead of fixed to the screen edge (see above). */
  inline?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const keyboard = useKeyboardOpen();
  const body = useRef<HTMLDivElement>(null);
  const withToolbar = (inline || keyboard) && !!toolbar;

  useLayoutEffect(() => {
    if (inline) return;
    const root = document.documentElement;
    root.dataset.actionBar = "";
    const el = body.current;
    const publish = () => el && root.style.setProperty("--action-bar-measured", `${el.offsetHeight}px`);
    const ro = el ? new ResizeObserver(publish) : null;
    if (el) {
      publish();
      ro?.observe(el);
    }
    return () => {
      ro?.disconnect();
      delete root.dataset.actionBar;
      root.style.removeProperty("--action-bar-measured");
    };
  }, [inline]);

  if (inline) {
    return (
      <div ref={body} data-action-row className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        {withToolbar && <div className="min-w-0 flex-1">{toolbar}</div>}
        <p
          role={statusLive ? "status" : undefined}
          aria-live={statusLive ? "polite" : undefined}
          className={withToolbar ? "sr-only" : "min-h-5 min-w-0 flex-1 text-sm leading-5 text-text-muted line-clamp-2"}
        >
          {status}
          {statusLive && <AnnounceHost />}
        </p>
        {!withToolbar && secondary}
        <button
          ref={ref}
          data-action-button
          type="button"
          aria-disabled={disabled}
          onClick={() => {
            if (!disabled) onAction();
          }}
          className="btn btn-primary ms-auto shrink-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:translate-y-0"
        >
          {label}
        </button>
        {!withToolbar && trailing}
      </div>
    );
  }

  return (
    <div
      data-bottom-chrome
      className={
        "fixed inset-x-0 bottom-0 z-40 border-t border-border shadow-lift lg:sticky lg:inset-x-auto lg:bottom-4 lg:mt-6 lg:rounded-3xl lg:border lg:pb-0 " +
        // Above the keyboard via transform, not `bottom`: it follows every frame of the keyboard animation and every iOS
        // pan without any layout, so typing never moves the page. (--keyboard-inset is 0 while no keyboard is open.)
        "keyboard-follow " +
        // No backdrop blur while the keyboard is open: re-blurring a bar that moves with the keyboard is very costly on phones.
        (keyboard ? "bg-surface " : "bg-surface/95 backdrop-blur ") +
        // The home-indicator inset only applies when nothing (the keyboard) sits between the bar and the screen edge.
        (keyboard ? "pb-0" : "pb-[var(--safe-bottom)]")
      }
    >
      <div ref={body} className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2">
        {withToolbar && <div className="min-w-0 flex-1">{toolbar}</div>}
        <p
          role={statusLive ? "status" : undefined}
          aria-live={statusLive ? "polite" : undefined}
          className={
            withToolbar
              ? "sr-only"
              : "order-first min-h-5 basis-full line-clamp-2 leading-5 sm:order-none sm:min-h-0 sm:min-w-0 sm:flex-1 sm:basis-0 " +
                (statusTone === "success"
                  ? "text-sm font-bold text-success"
                  : statusTone === "danger"
                    ? "text-sm font-bold text-danger"
                    : "text-xs text-text-muted sm:text-sm")
          }
        >
          {status}
          {statusLive && <AnnounceHost />}
        </p>
        {!withToolbar && secondary}
        <button
          ref={ref}
          data-action-button
          type="button"
          aria-disabled={disabled}
          onClick={() => {
            if (!disabled) onAction();
          }}
          className="btn btn-primary ms-auto shrink-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:translate-y-0"
        >
          {label}
        </button>
        {!withToolbar && trailing}
      </div>
    </div>
  );
}
