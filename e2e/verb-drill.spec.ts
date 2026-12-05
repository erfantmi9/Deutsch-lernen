import { expect, test } from "@playwright/test";
import { gotoVerbs, installFakeKeyboard, VERBS_NAV } from "./helpers";
import type { Page } from "@playwright/test";

/** Visible = fully inside the viewport (the practice page has no fixed bar that could cover it). */
async function expectOnScreen(page: Page, selector: string) {
  const box = (await page.locator(selector).boundingBox())!;
  const vh = page.viewportSize()!.height;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(vh + 1);
}

for (const locale of ["en", "fa"] as const) {
  test.describe(`verb drill (${locale})`, () => {
    test("answering shows feedback and Next without scrolling", async ({ page }) => {
      await page.goto(`/${locale}/verbs/practice`);
      await page.locator("#verb-answer").fill("x");
      const aux = page.locator("[data-aux-choice] [role=radio]");
      if ((await aux.count()) > 0) await aux.first().click(); // Perfekt: pick auxiliary

      const action = page.locator("[data-action-button]");
      await action.click(); // Check
      const feedback = page.locator("main [role=status].min-h-feedback");
      await expect(feedback).not.toBeEmpty();
      await expect(feedback).toBeInViewport();
      await expect(action).toBeInViewport();
      await expect(action).toBeFocused(); // focus never dropped
      await expectOnScreen(page, "main [role=status].min-h-feedback > div");

      await action.click(); // Next -> new question, input focused again
      await expect(page.locator("#verb-answer")).toBeFocused();
      await expect(page.locator("#verb-answer")).toHaveValue("");
    });

    test("disabled Check says what is missing", async ({ page }) => {
      await page.goto(`/${locale}/verbs/practice`);
      const action = page.locator("[data-action-button]");
      await expect(action).toHaveAttribute("aria-disabled", "true");
      await expect(page.locator("[data-action-button]").locator("xpath=preceding-sibling::p")).not.toBeEmpty();
    });

    test("reset asks for confirmation", async ({ page }) => {
      await page.goto(`/${locale}/verbs/practice`);
      await page.locator("main button.btn-ghost").last().click();
      await expect(page.locator("dialog[open]")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog[open]")).toHaveCount(0);
    });

    test("practice is its own focus-mode page; close keeps the list's filters; old ?practice=1 links still work", async ({ page }) => {
      await gotoVerbs(page, `/${locale}/verbs?type=irregular`);
      await page.locator("main a[data-practice-link]").click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/verbs/practice\\?type=irregular$`), VERBS_NAV);
      await expect(page.locator("#verb-answer")).toBeVisible();
      await expect(page.locator("header.app-header")).toBeHidden();
      await expect(page.locator("nav.app-bottom-nav")).toBeHidden();
      await expect(page.locator("[data-bottom-chrome]:visible")).toHaveCount(0);

      await page.locator("main a[aria-label]").first().click(); // ✕
      await expect(page).toHaveURL(new RegExp(`/${locale}/verbs\\?type=irregular$`));
      await expect(page.locator("header.app-header")).toBeVisible();

      await page.goto(`/${locale}/verbs?type=irregular&practice=1`);
      await expect(page).toHaveURL(new RegExp(`/${locale}/verbs/practice\\?type=irregular$`));
      await expect(page.locator("#verb-answer")).toBeVisible();
    });

    test("a round has 15 questions, then a summary with the missed verbs", async ({ page }) => {
      await page.goto(`/${locale}/verbs/practice`);
      const action = page.locator("[data-action-button]");
      const counter = page.locator("[data-round-counter]");
      for (let i = 1; i <= 15; i++) {
        await expect(counter).toHaveText(`${i} / 15`);
        await page.locator("#verb-answer").fill("x"); // always wrong
        const aux = page.locator("[data-aux-choice] [role=radio]");
        if ((await aux.count()) > 0) await aux.first().click();
        await action.click(); // Check
        await action.click(); // Next / See results
      }
      const summary = page.locator("[data-round-summary]");
      await expect(summary).toBeVisible();
      await expect(summary.locator("h2")).toBeFocused();
      await expect(summary).toContainText(locale === "fa" ? "۰" : "0");
      await expect(summary.locator("ul a").first()).toHaveAttribute("href", new RegExp(`/${locale}/verbs/`));
      await expect(page.locator("#verb-answer")).toBeHidden();

      await summary.locator("[data-practice-missed]").click(); // new round over the missed verbs only
      await expect(counter).toHaveText("1 / 15");
      await expect(page.locator("#verb-answer")).toBeFocused();
    });
  });
}

// Typed drill with the on-screen keyboard (a faked ~290px one that opens/closes with focus).
for (const mode of ["present", "perfekt"] as const) {
  test(`verb drill (${mode}) with the keyboard open: nothing moves, question + field + button above the keyboard`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "an on-screen keyboard only exists on phones");
    await installFakeKeyboard(page, 290);
    await page.addInitScript((m) => {
      if (!sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem("deutsch-learner:verbs", JSON.stringify({ state: { score: 0, streak: 0, bestStreak: 0, wrongVerbIds: [], mode: m }, version: 1 }));
      }
    }, mode);
    await page.goto("/en/verbs/practice");
    const field = page.locator("#verb-answer");
    const card = page.locator("main form .card-hero");
    const action = page.locator("[data-action-button]");
    const vh = page.viewportSize()!.height;
    await expect(field).toBeFocused();
    await field.evaluate((el) => (el as HTMLInputElement).blur());
    await page.waitForTimeout(400);
    const boxes = async () => ({
      card: (await card.boundingBox())!,
      field: (await field.boundingBox())!,
      button: (await action.boundingBox())!,
      scrollY: await page.evaluate(() => scrollY),
    });
    const before = await boxes();

    await field.focus();
    await expect(page.locator("html[data-keyboard]")).toHaveCount(1);
    await page.waitForTimeout(300);
    expect(await boxes()).toEqual(before);
    expect(before.button.y + before.button.height).toBeLessThanOrEqual(vh - 290);

    await page.keyboard.type("gegangen", { delay: 10 });
    for (let i = 0; i < 3; i++) await page.keyboard.press("Backspace");
    await page.locator("[data-action-row] [role=group] button").first().click(); // ä
    await expect(field).toBeFocused();
    await expect(field).toHaveValue(/ä/);
    expect(await boxes()).toEqual(before);

    const aux = page.locator("[data-aux-choice] [role=radio]");
    if ((await aux.count()) > 0) {
      await aux.first().click();
      await field.focus();
    }
    await page.keyboard.press("Enter"); // answer: the field blurs, the keyboard closes
    const feedback = page.locator("main [role=status].min-h-feedback > div");
    await expect(feedback).toBeVisible();
    await expect(action).toBeFocused();
    await expect(feedback).toBeInViewport({ ratio: 1 });
  });
}
