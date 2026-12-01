import { describe, expect, it } from "vitest";
import {
  CLOSE_PX,
  INITIAL_KEYBOARD_STATE,
  OPEN_PX,
  RELAYOUT_PX,
  nextKeyboardState,
  nextLayoutHeight,
  type KeyboardState,
  type ViewportSample,
} from "@/components/ui/useKeyboardOpen";

const full: ViewportSample = { innerWidth: 375, innerHeight: 667, height: 667, offsetTop: 0, scale: 1, editing: false };

/** Feed samples one after another, like viewport events. */
function run(...samples: Partial<ViewportSample>[]): KeyboardState {
  return samples.reduce<KeyboardState>((s, v) => nextKeyboardState(s, { ...full, ...v }), INITIAL_KEYBOARD_STATE);
}

describe("nextKeyboardState", () => {
  it("is closed with no keyboard", () => {
    expect(run({})).toMatchObject({ open: false, height: 0, inset: 0 });
  });

  it("opens for an iOS keyboard (layout viewport unchanged, visual viewport shrinks)", () => {
    expect(run({}, { editing: true, height: 377 })).toMatchObject({ open: true, height: 290, inset: 290 });
  });

  it("needs a focused text field: a shrunken viewport without one is browser chrome or a resize, not a keyboard", () => {
    expect(run({}, { editing: false, height: 377 })).toMatchObject({ open: false, inset: 0 });
  });

  it("opens only above OPEN_PX", () => {
    expect(run({}, { editing: true, height: 667 - (OPEN_PX - 1) }).open).toBe(false);
    expect(run({}, { editing: true, height: 667 - OPEN_PX }).open).toBe(true);
  });

  it("hysteresis: once open it stays open down to CLOSE_PX, then closes", () => {
    const opened = run({}, { editing: true, height: 377 });
    const between = nextKeyboardState(opened, { ...full, editing: true, height: 667 - (OPEN_PX - 20) });
    expect(between.open).toBe(true); // below OPEN_PX but above CLOSE_PX: still open, no flicker
    const low = nextKeyboardState(between, { ...full, editing: true, height: 667 - (CLOSE_PX - 1) });
    expect(low.open).toBe(false);
    // ...and from closed, the same in-between height does not reopen it.
    expect(nextKeyboardState(low, { ...full, editing: true, height: 667 - (OPEN_PX - 20) }).open).toBe(false);
  });

  it("iOS panning while typing moves the bar offset but never closes the keyboard", () => {
    let s = run({}, { editing: true, height: 377 });
    for (const offsetTop of [40, 120, 200, 260, 90, 0]) {
      s = nextKeyboardState(s, { ...full, editing: true, height: 377, offsetTop });
      expect(s.open).toBe(true);
      expect(s.height).toBe(290); // keyboard height ignores the pan
      expect(s.inset).toBe(Math.max(0, 290 - offsetTop)); // the bar follows the visual viewport bottom
    }
  });

  it("QuickType bar appearing / disappearing (~44px) keeps it open", () => {
    let s = run({}, { editing: true, height: 377 });
    s = nextKeyboardState(s, { ...full, editing: true, height: 377 + 44 });
    expect(s.open).toBe(true);
    s = nextKeyboardState(s, { ...full, editing: true, height: 377 });
    expect(s.open).toBe(true);
  });

  it("closes when the field loses focus even if the viewport has not been updated yet (iOS stale viewport)", () => {
    const opened = run({}, { editing: true, height: 377 });
    expect(nextKeyboardState(opened, { ...full, editing: false, height: 377 })).toMatchObject({ open: false, inset: 0 });
  });

  it("Android resizes-content: the layout viewport shrinks too; detected from the baseline, bar offset ~0", () => {
    const s = run({}, { editing: true, innerHeight: 377, height: 377 });
    expect(s).toMatchObject({ open: true, height: 290, inset: 0 });
  });

  it("rotation resets the baseline (new width)", () => {
    const s = run({}, { editing: true, innerWidth: 667, innerHeight: 375, height: 375 });
    expect(s.open).toBe(false);
  });

  it("ignores pinch zoom (scale > 1): the visual viewport shrinks for that reason, not because of a keyboard", () => {
    expect(run({}, { editing: true, height: 400, scale: 1.5 }).open).toBe(false);
  });

  it("never gives a negative bar offset (overscroll)", () => {
    expect(run({}, { editing: true, height: 377, offsetTop: 400 }).inset).toBe(0);
  });
});

describe("nextLayoutHeight (the only keyboard value layout may read)", () => {
  it("publishes on open and clears on close", () => {
    expect(nextLayoutHeight(0, true, 290)).toBe(290);
    expect(nextLayoutHeight(290, false, 0)).toBe(0);
    expect(nextLayoutHeight(0, false, 0)).toBeNull();
  });

  it("ignores small changes while open (typing, QuickType bar)", () => {
    expect(nextLayoutHeight(290, true, 290 + 44)).toBeNull();
    expect(nextLayoutHeight(290, true, 290 - RELAYOUT_PX)).toBeNull();
  });

  it("follows big changes while open (rotation, a different keyboard)", () => {
    expect(nextLayoutHeight(290, true, 290 + RELAYOUT_PX + 1)).toBe(290 + RELAYOUT_PX + 1);
  });
});
