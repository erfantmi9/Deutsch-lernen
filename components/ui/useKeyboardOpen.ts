"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the on-screen keyboard is open, derived from the visual viewport.
 *
 * Why: on iOS Safari (and Android Chrome in "resizes-visual" mode) the keyboard overlays the page without resizing the
 * layout viewport, so `position: fixed; bottom: 0` ends up underneath it. The visual viewport does shrink:
 *
 *     keyboard height = full layout height - visualViewport.height              (decides OPEN / CLOSED)
 *     bar offset      = innerHeight - (visualViewport.offsetTop + visualViewport.height)   (where the bar must sit)
 *
 * The two are different on purpose. iOS pans the visual viewport (offsetTop) while you type, so the bar offset shrinks
 * and grows with every caret move; deciding open/closed from it made the state flip mid-typing (.kb-hide flickered and
 * the page jumped). The keyboard height ignores panning.
 *
 * Three channels, so typing never changes layout:
 * - `--keyboard-inset` (bar offset, px): written at most once per frame, used ONLY in `transform` by the fixed action
 *   bar. Transforms don't cause layout, so this can follow the keyboard and the pan freely.
 * - `--keyboard-h` (settled keyboard height): written only when the keyboard opens or closes (or its height changes a
 *   lot, e.g. rotation). It feeds --bottom-chrome-h → <main> padding and html scroll-padding, i.e. layout.
 * - React state and `html[data-keyboard]` (.kb-hide etc.): OPEN / CLOSED only, with hysteresis (open above
 *   OPEN_PX, close below CLOSE_PX) and committed once it has held for SETTLE_MS.
 *
 * With interactive-widget=resizes-content (Android Chrome) the keyboard shrinks the layout viewport instead; the "full
 * layout height" baseline (the innerHeight seen while no text field had focus) still detects it, and the bar offset is
 * then ~0 because the layout viewport already ends at the keyboard.
 *
 * One shared store: any number of components may call the hook; listeners are attached once.
 */

/** Open only above this: smaller differences are browser chrome (URL / tool bar collapsing), not a keyboard. */
export const OPEN_PX = 150;
/** Once open, stay open until the keyboard height drops below this (QuickType bar, panning, animation jitter). */
export const CLOSE_PX = 80;
/** While open, only re-publish the settled keyboard height (layout!) for changes bigger than this (rotation, emoji keyboard). */
export const RELAYOUT_PX = 100;
/** iOS sometimes leaves visualViewport stale (or fires no event) when the keyboard closes: re-measure after blur. */
const REMEASURE_AFTER_BLUR_MS = 300;
/** Above this the user is pinch-zooming: the visual viewport shrinks for that reason, not because of a keyboard. */
const MAX_UNZOOMED_SCALE = 1.01;
/** An open / closed change must hold this long before React and the layout react (keyboard animation is ~250ms). */
const SETTLE_MS = 150;

export interface ViewportSample {
  innerWidth: number;
  innerHeight: number;
  /** visualViewport.height / offsetTop / scale */
  height: number;
  offsetTop: number;
  scale: number;
  /** A text field has focus. No focused field, no keyboard. */
  editing: boolean;
}

export interface KeyboardState {
  /** innerHeight while no text field had focus, for the current width (the "full" layout height). */
  baseline: number;
  baselineWidth: number;
  /** Open / closed with hysteresis, unsettled (follows every frame). */
  open: boolean;
  /** Keyboard height in px (0 when closed). Independent of panning. */
  height: number;
  /** How far the fixed bar must move up (px): the part of the layout viewport below the visual viewport. */
  inset: number;
}

export const INITIAL_KEYBOARD_STATE: KeyboardState = { baseline: 0, baselineWidth: -1, open: false, height: 0, inset: 0 };

/** Pure, exported for tests: the next keyboard state for a viewport sample. */
export function nextKeyboardState(prev: KeyboardState, v: ViewportSample): KeyboardState {
  let { baseline, baselineWidth } = prev;
  if (!v.editing || v.innerWidth !== baselineWidth) {
    // Nothing to type into (or rotated): whatever we see now is the full height.
    baseline = v.innerHeight;
    baselineWidth = v.innerWidth;
  } else {
    baseline = Math.max(baseline, v.innerHeight);
  }
  const zoomed = v.scale > MAX_UNZOOMED_SCALE;
  const raw = v.editing && !zoomed ? Math.max(0, Math.round(baseline - v.height)) : 0;
  const open = prev.open ? raw >= CLOSE_PX : raw >= OPEN_PX;
  const inset = open ? Math.max(0, Math.round(v.innerHeight - v.height - v.offsetTop)) : 0;
  return { baseline, baselineWidth, open, height: open ? raw : 0, inset };
}

/** Pure, exported for tests: the settled keyboard height to publish to layout, or null to leave it as it is. */
export function nextLayoutHeight(published: number, open: boolean, height: number): number | null {
  if (!open) return published === 0 ? null : 0;
  if (published === 0 || Math.abs(height - published) > RELAYOUT_PX) return height;
  return null;
}

function isEditable(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) {
    return !el.readOnly && !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"].includes(el.type);
  }
  return (el as HTMLElement).isContentEditable === true;
}

let open = false;
const subscribers = new Set<() => void>();
let detach: (() => void) | null = null;

function attach() {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  let state = INITIAL_KEYBOARD_STATE;
  let writtenInset = -1;
  let layoutHeight = 0;
  let frame = 0;
  let settleTimer = 0;
  let blurTimer = 0;

  const publishLayoutHeight = (h: number) => {
    layoutHeight = h;
    if (h > 0) root.style.setProperty("--keyboard-h", `${h}px`);
    else root.style.removeProperty("--keyboard-h");
  };

  const commitOpen = (next: boolean) => {
    if (next === open) return;
    open = next;
    const h = nextLayoutHeight(layoutHeight, open, state.height);
    if (h !== null) publishLayoutHeight(h);
    if (open) root.dataset.keyboard = "";
    else delete root.dataset.keyboard;
    subscribers.forEach((notify) => notify());
  };

  const measure = () => {
    frame = 0;
    state = nextKeyboardState(state, {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      height: vv.height,
      offsetTop: vv.offsetTop,
      scale: vv.scale,
      editing: isEditable(document.activeElement),
    });
    // Compositor-only channel: the bar's transform.
    if (state.inset !== writtenInset) {
      writtenInset = state.inset;
      root.style.setProperty("--keyboard-inset", `${state.inset}px`);
    }
    // Layout channel while open: only for big changes (rotation, a different keyboard), never per keystroke.
    if (open && state.open) {
      const h = nextLayoutHeight(layoutHeight, true, state.height);
      if (h !== null) publishLayoutHeight(h);
    }
    window.clearTimeout(settleTimer);
    if (state.open !== open) {
      const target = state.open;
      settleTimer = window.setTimeout(() => commitOpen(target), SETTLE_MS);
    }
  };
  // Coalesce bursts of resize / scroll / focus events into one measurement per frame.
  const schedule = () => {
    if (!frame) frame = window.requestAnimationFrame(measure);
  };

  measure();
  const onFocusOut = () => {
    window.clearTimeout(blurTimer);
    blurTimer = window.setTimeout(schedule, REMEASURE_AFTER_BLUR_MS);
  };
  vv.addEventListener("resize", schedule);
  vv.addEventListener("scroll", schedule); // iOS pans the visual viewport (offsetTop): only the bar transform follows
  document.addEventListener("focusin", schedule);
  document.addEventListener("focusout", onFocusOut);
  detach = () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(settleTimer);
    window.clearTimeout(blurTimer);
    document.removeEventListener("focusin", schedule);
    document.removeEventListener("focusout", onFocusOut);
    vv.removeEventListener("resize", schedule);
    vv.removeEventListener("scroll", schedule);
    open = false;
    root.style.removeProperty("--keyboard-inset");
    root.style.removeProperty("--keyboard-h");
    delete root.dataset.keyboard;
  };
}

function subscribe(notify: () => void) {
  if (subscribers.size === 0) attach();
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
    if (subscribers.size === 0) {
      detach?.();
      detach = null;
    }
  };
}

/** True while the on-screen keyboard is open (settled state; pixel values live in CSS, see above). */
export function useKeyboardOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open, () => false);
}

/**
 * True when `el` sits fully between the sticky header and whatever is fixed at the bottom (bar / nav), inside the
 * visual viewport (so above an on-screen keyboard too).
 */
export function isComfortablyVisible(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const vv = window.visualViewport;
  const vTop = vv?.offsetTop ?? 0;
  const vBottom = vTop + (vv?.height ?? window.innerHeight);
  const top = Math.max(vTop, document.querySelector("header")?.getBoundingClientRect().bottom ?? 0);
  // Highest visible fixed-bottom element (bottom nav or action bar; the hidden one has display:none).
  const bottom = Math.min(
    vBottom,
    ...[...document.querySelectorAll("[data-bottom-chrome]")]
      .filter((c) => getComputedStyle(c).display !== "none")
      .map((c) => c.getBoundingClientRect().top),
  );
  return r.top >= top - 0.5 && r.bottom <= bottom + 0.5;
}

/**
 * Call once when the keyboard opens: bring `el` (question + field) above the keyboard and the bar, unless it already
 * is. Instant ("auto"), not smooth: a smooth scroll runs for ~300ms and fights Safari's own caret scrolling.
 */
export function revealAboveKeyboard(el: HTMLElement | null, block: ScrollLogicalPosition = "end") {
  if (!el || isComfortablyVisible(el)) return;
  el.scrollIntoView({ block, behavior: "auto" });
}
