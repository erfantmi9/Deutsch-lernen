import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { bottomChromeTop, installFakeKeyboard, seedQuiz } from "./helpers";

const action = (page: Page) => page.locator("[data-action-button]");
const bar = (page: Page) => action(page).locator("xpath=ancestor::*[@data-bottom-chrome]");

const messages = (locale: string) => JSON.parse(readFileSync(`messages/${locale}.json`, "utf8"));

test.describe("action bar geometry", () => {
  test("--bottom-chrome-h = measured bar height + --safe-bottom (home indicator)", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the bar is fixed to the screen edge on mobile only");
    await seedQuiz(page, false);
    await page.goto("/en/arcade");
    await expect(action(page)).toBeVisible();
    // Pretend to be on a phone with a home indicator (headless Chromium reports 0 for env(safe-area-inset-bottom)).
    await page.addStyleTag({ content: ":root { --safe-bottom: 34px !important; }" });
    await expect(async () => {
      const m = await page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.cssText = "position:absolute;visibility:hidden;height:var(--bottom-chrome-h)";
        document.body.appendChild(probe);
        const chrome = probe.getBoundingClientRect().height;
        probe.remove();
        const el = document.querySelector("[data-action-button]")!.closest("[data-bottom-chrome]")!;
        return { chrome, bar: el.getBoundingClientRect().height, bottom: el.getBoundingClientRect().bottom, vh: innerHeight };
      });
      expect(Math.abs(m.chrome - m.bar)).toBeLessThanOrEqual(2); // 1px border-top is the only difference
      expect(m.bar).toBeGreaterThan(34 + 44); // the inset really is inside the bar
      expect(Math.abs(m.bottom - m.vh)).toBeLessThanOrEqual(1);
    }).toPass({ timeout: 3000 });
  });

  test("the viewport meta asks for viewport-fit=cover (otherwise env(safe-area-inset-*) is always 0 on iOS)", async ({ page }) => {
    await page.goto("/en/arcade");
    expect(await page.locator('meta[name="viewport"]').getAttribute("content")).toContain("viewport-fit=cover");
  });

  test("the bar sits flush at the bottom edge on mobile", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile only");
    await seedQuiz(page, false);
    await page.goto("/en/arcade");
    const b = (await bar(page).boundingBox())!;
    expect(Math.abs(b.y + b.height - page.viewportSize()!.height)).toBeLessThanOrEqual(1);
  });

  // /en/sentences: the first visit shows the mini lesson open, which makes the page taller than the screen.
  for (const path of ["/en/arcade", "/en/verbs/practice", "/en/verbs", "/en/grammar", "/en/sentences", "/en/exam"]) {
    test(`the end of the page is not covered by the fixed bar (${path})`, async ({ page }) => {
      await seedQuiz(page, false);
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(async () => {
        const top = await bottomChromeTop(page);
        const last = await page.evaluate(() => {
          const kids = [...document.querySelector("main")!.children].filter((c) => (c as HTMLElement).offsetHeight > 0);
          return kids[kids.length - 1].getBoundingClientRect().bottom;
        });
        expect(last).toBeLessThanOrEqual(top + 1);
      }).toPass({ timeout: 3000 });
    });
  }
});

test("a keyboard that closes WITHOUT any viewport event (iOS offsetTop quirk) is picked up ~300ms after blur", async ({ page, isMobile }) => {
  test.skip(!isMobile, "an on-screen keyboard only exists on phones");
  await installFakeKeyboard(page, 290, { silentClose: true });
  // A page that still has the fixed bar (the practice pages keep their button in the flow).
  await page.goto("/en/listen/dictation");
  await page.locator("[data-action-button]").click(); // Start
  const field = page.locator("#dictation-answer");
  await field.focus();
  const vh = page.viewportSize()!.height;
  await expect(async () => {
    const b = (await bar(page).boundingBox())!;
    expect(Math.abs(b.y + b.height - (vh - 290))).toBeLessThanOrEqual(1); // keyboard open: bar above it
  }).toPass({ timeout: 3000 });
  await field.evaluate((el) => (el as HTMLInputElement).blur()); // no resize/scroll event follows
  await expect(async () => {
    const b = (await bar(page).boundingBox())!;
    expect(Math.abs(b.y + b.height - vh)).toBeLessThanOrEqual(1); // back at the bottom thanks to the re-measure
  }).toPass({ timeout: 2000 });
});

test("typing with the keyboard open moves nothing: no scroll, no layout change, keyboard state never flips", async ({ page, isMobile }) => {
  test.skip(!isMobile, "an on-screen keyboard only exists on phones");
  await installFakeKeyboard(page, 290);
  await page.goto("/en/verbs/practice");
  const field = page.locator("#verb-answer");
  await field.focus();
  await expect(page.locator("html[data-keyboard]")).toHaveCount(1);
  await page.waitForTimeout(400); // the one scroll on opening is done
  // Record every keyboard-state flip and every layout-relevant change from here on.
  const snapshot = () =>
    page.evaluate(() => ({
      scrollY: Math.round(window.scrollY),
      fieldTop: Math.round(document.querySelector("#verb-answer")!.getBoundingClientRect().top),
      chrome: getComputedStyle(document.documentElement).scrollPaddingBottom,
      mainPad: getComputedStyle(document.querySelector("main")!).paddingBottom,
      keyboard: document.documentElement.hasAttribute("data-keyboard"),
    }));
  await page.evaluate(() => {
    (window as unknown as { flips: number }).flips = 0;
    new MutationObserver(() => (window as unknown as { flips: number }).flips++).observe(document.documentElement, {
      attributeFilter: ["data-keyboard"],
    });
  });
  const before = await snapshot();
  await page.keyboard.type("abcdefghijklmno", { delay: 20 });
  for (let i = 0; i < 5; i++) await page.keyboard.press("Backspace");
  await page.waitForTimeout(300);
  expect(await snapshot()).toEqual(before);
  expect(await page.evaluate(() => (window as unknown as { flips: number }).flips)).toBe(0);
});

test.describe("status line", () => {
  // The strings a status can show, in the longest languages, plus synthetic worst cases.
  const STATUS_KEYS: [string, string][] = [
    ["Arcade", "chooseArticle"],
    ["Grammar", "missingAnswer"],
    ["Grammar", "missingChoice"],
    ["Verbs", "missingAux"],
    ["Verbs", "missingAnswer"],
  ];
  const WORST: Record<string, string> = {
    de: "Bitte zuerst alle Wörter in der richtigen Reihenfolge auf die Antwortzeile setzen, danach prüfen und anschließend die Satzerklärung lesen",
    fa: "لطفاً ابتدا همهٔ کلمه‌ها را به ترتیب درست روی خط پاسخ بگذارید، سپس بررسی کنید و بعد توضیح جمله را بخوانید",
    en: "Please place all the words on the answer line in the right order first, then check and read the sentence explanation afterwards",
  };

  for (const locale of ["de", "fa", "en"] as const) {
    test(`long status text (${locale}) is clamped to two lines and never squeezes the controls`, async ({ page }) => {
      await seedQuiz(page, false);
      await page.goto(`/${locale}/arcade`);
      await expect(action(page)).toBeVisible();
      const m = messages(locale);
      const candidates = [...STATUS_KEYS.map(([ns, k]) => m[ns]?.[k] as string).filter(Boolean), WORST[locale]];
      const vw = page.viewportSize()!.width;
      const vh = page.viewportSize()!.height;

      for (const text of candidates) {
        await page.evaluate((txt) => {
          document.querySelector("[data-action-button]")!.closest("[data-bottom-chrome]")!.querySelector("p[role=status]")!.textContent = txt;
        }, text);
        const r = await page.evaluate(() => {
          const barEl = document.querySelector("[data-action-button]")!.closest("[data-bottom-chrome]")!;
          const p = barEl.querySelector("p[role=status]") as HTMLElement;
          const btn = document.querySelector("[data-action-button]")!.getBoundingClientRect();
          const lh = parseFloat(getComputedStyle(p).lineHeight);
          return { lines: p.getBoundingClientRect().height / lh, barH: barEl.getBoundingClientRect().height, barScroll: barEl.scrollWidth - barEl.clientWidth, btnL: btn.left, btnR: btn.right, btnW: btn.width };
        });
        expect(r.lines, text).toBeLessThanOrEqual(2.05); // clamped
        expect(r.barScroll, text).toBeLessThanOrEqual(0); // no horizontal overflow inside the bar
        expect(r.btnL, text).toBeGreaterThanOrEqual(0);
        expect(r.btnR, text).toBeLessThanOrEqual(vw + 0.5);
        expect(r.btnW, text).toBeGreaterThanOrEqual(80); // the button keeps its size
        expect(r.barH, text).toBeLessThanOrEqual(vh * 0.25 + 1); // fixed chrome <= ~25% of the screen
      }
    });
  }
});

test.describe("one live region speaks per answer", () => {
  const liveText = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll("[role=status], [aria-live=polite], [aria-live=assertive]")]
        .map((el) => (el.textContent ?? "").trim())
        .filter((t) => t.length > 0),
    );

  test("arcade: after answering only the feedback region has text (bar status is empty)", async ({ page }) => {
    await seedQuiz(page, false);
    await page.goto("/en/arcade");
    await page.locator("section [role=group] button.candy").first().click();
    await expect(action(page)).toHaveAttribute("aria-disabled", "false");
    const live = await liveText(page);
    expect(live, JSON.stringify(live)).toHaveLength(1);
    expect(live[0]).toMatch(/Correct|Not quite/);
  });

  test("verb drill: after answering only the feedback region has text", async ({ page }) => {
    await page.goto("/en/verbs/practice");
    await page.locator("#verb-answer").fill("x");
    const aux = page.locator("[data-aux-choice] [role=radio]");
    if ((await aux.count()) > 0) await aux.first().click();
    await action(page).click();
    await expect(page.locator("main .feedback-success, main .feedback-error")).toBeVisible();
    const live = await liveText(page);
    expect(live, JSON.stringify(live)).toHaveLength(1);
  });
});
