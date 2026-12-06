import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

const VERBS: { id: string; infinitive: string; example: { de: string; blank?: string; en: string; fa: string } }[] = JSON.parse(
  readFileSync("data/verbs/a1.json", "utf8"),
);

/** Present mode, so pack practice asks a form or a sentence, half and half. */
async function presentMode(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "deutsch-learner:verbs",
      JSON.stringify({ state: { score: 0, streak: 0, bestStreak: 0, wrongVerbIds: [], mode: "present", completedPacks: [] }, version: 1 }),
    );
  });
}

/** Answer form questions with "x" until a sentence question comes (each question is one with probability 1/2). */
async function untilSentence(page: Page) {
  const action = page.locator("[data-action-button]");
  for (let i = 0; i < 14; i++) {
    if (await page.locator("[data-drill-sentence]").isVisible()) return;
    await page.locator("#verb-answer").fill("x");
    await action.click();
    await action.click();
  }
  await expect(page.locator("[data-drill-sentence]")).toBeVisible();
}

/** The verb whose example is on screen: the sentence without its blank is the text around the gap. */
async function currentVerb(page: Page) {
  // The gap holds a screen-reader-only "___".
  const shown = (await page.locator("[data-drill-sentence]").innerText()).replace("___", "").replace(/\s+/gu, " ").trim();
  const verb = VERBS.find((v) => v.example.blank && v.example.de.replace(v.example.blank, "").replace(/\s+/gu, " ").trim() === shown);
  expect(verb, `no verb for "${shown}"`).toBeDefined();
  return verb!;
}

for (const locale of ["en", "fa"] as const) {
  test(`pack practice asks the example sentence with the verb left out (${locale})`, async ({ page }) => {
    await presentMode(page);
    await page.goto(`/${locale}/verbs/practice?pack=core`);
    await untilSentence(page);
    const verb = await currentVerb(page);
    await expect(page.locator("main")).toContainText(`(${verb.infinitive})`);
    await expect(page.locator("main")).toContainText(verb.example[locale]);
    await expect(page.locator("#verb-answer")).toBeFocused();

    await page.locator("#verb-answer").fill(verb.example.blank!.toLowerCase());
    await page.locator("[data-action-button]").click();
    await expect(page.locator("[data-drill-gap]")).toHaveText(verb.example.blank!);
    const feedback = page.locator("main [role=status]").filter({ hasText: "✓" });
    await expect(feedback).toContainText(verb.example.de);
  });
}

test("a wrong word shows the whole right sentence and fills the gap", async ({ page }) => {
  await presentMode(page);
  await page.goto("/en/verbs/practice?pack=core");
  await untilSentence(page);
  const verb = await currentVerb(page);
  await page.locator("#verb-answer").fill("falsch");
  await page.locator("[data-action-button]").click();
  await expect(page.locator("main [role=status]").filter({ hasText: "✗" })).toContainText(verb.example.de);
  await expect(page.locator("[data-drill-gap]")).toHaveText(verb.example.blank!);
});

test("filter practice (not a pack) asks no sentences", async ({ page }) => {
  await presentMode(page);
  await page.goto("/en/verbs/practice");
  const action = page.locator("[data-action-button]");
  for (let i = 0; i < 8; i++) {
    await expect(page.locator("#verb-answer")).toBeVisible();
    await expect(page.locator("[data-drill-sentence]")).toHaveCount(0);
    await page.locator("#verb-answer").fill("x");
    await action.click();
    await action.click();
  }
});
