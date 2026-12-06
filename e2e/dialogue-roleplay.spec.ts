import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// Role-play levels (choose / build the sentence), "you want to say" in the learner's language, the partner heard in
// the recorded voice, and the read view's word sheet linking a verb to its page.

const M = { en: JSON.parse(readFileSync("messages/en.json", "utf8")), fa: JSON.parse(readFileSync("messages/fa.json", "utf8")) };
type Line = { speaker: string; de: string; en: string; fa: string };
const D = (JSON.parse(readFileSync("data/dialogues/a1.json", "utf8")) as { id: string; lines: Line[] }[])[0];
const ROLE = D.lines[1].speaker; // the second speaker: the partner's first line comes at once
const MINE = D.lines.filter((l) => l.speaker === ROLE);

const action = (page: Page) => page.locator("[data-action-button]");
const status = (page: Page) => action(page).locator("xpath=ancestor::*[@data-bottom-chrome]").locator("[role=status]");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

async function startRolePlay(page: Page, locale: "en" | "fa", level: "choose" | "build") {
  await page.goto(`/${locale}/dialogues/${D.id}`);
  const m = M[locale].Dialogues;
  await page.getByRole("group", { name: m.modeLabel }).getByRole("button", { name: m.modes.roleplay, exact: true }).click();
  await page.locator(`[data-rp-level=${level}]`).click();
  await expect(page.locator(`[data-rp-level=${level}]`)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: m.roleplay.playAs.replace("{name}", ROLE) }).click();
}

/** Tap the words of `sentence` in this order. */
async function build(page: Page, words: string[]) {
  for (const w of words) {
    await page
      .locator("[data-rp-tiles] button:not([aria-disabled=true])")
      .filter({ hasText: new RegExp(`^${escape(w)}$`) })
      .first()
      .click();
  }
}

for (const locale of ["en", "fa"] as const) {
  test(`build the sentence: put the words in order; "you want to say" in ${locale}; a wrong order shows the line`, async ({ page }) => {
    test.setTimeout(90_000); // every word of every line is a tap
    const m = M[locale].Dialogues.roleplay;
    await startRolePlay(page, locale, "build");
    const say = page.locator("[data-rp-say]");

    for (const [step, line] of MINE.entries()) {
      await expect(say).toContainText(line[locale]);
      await expect(status(page)).toHaveText(m.buildTurn);
      await expect(action(page)).toHaveText(m.check);
      await expect(action(page)).toHaveAttribute("aria-disabled", "true");
      const words = line.de.trim().split(/\s+/u);
      const wrong = step === 0 && new Set(words).size > 1;
      if (step === 0) {
        // A placed tile goes back when tapped.
        await build(page, [words[0]]);
        await page.locator("[data-rp-built] button").first().click();
        await expect(page.locator("[data-rp-built] button")).toHaveCount(0);
      }
      await build(page, wrong ? [...words.slice(1), words[0]] : words);
      await expect(action(page)).toBeFocused();
      await action(page).click();
      if (wrong) await expect(status(page)).toContainText(`${m.wrong} ${line.de}`);
      else await expect(status(page)).toContainText(m.correct);
      await expect(page.locator("[data-line]").last()).toContainText(line.de);
      await action(page).click();
    }
    await expect(page.getByRole("heading", { name: m.done })).toBeFocused();
    const n = MINE.length - 1;
    await expect(status(page)).toContainText(locale === "fa" ? n.toLocaleString("fa-IR") : String(n));
  });
}

test("choose the reply: the prompt says what to say, and one wrong reply is the same character's other line", async ({ page }) => {
  await startRolePlay(page, "en", "choose");
  await expect(page.locator("[data-rp-say]")).toContainText(MINE[0].en);
  const choices = await page.locator("[data-choices-panel] [role=group] button").allInnerTexts();
  expect(choices.map((c) => c.trim())).toContain(MINE[0].de);
  const others = MINE.slice(1).map((l) => l.de).filter((de) => de.split(" ").length >= 3);
  if (others.length > 0) expect(choices.filter((c) => others.includes(c.trim()))).toHaveLength(1);
  // After the round, the summary offers the harder level.
  for (const line of MINE) {
    await page.locator("[data-choices-panel] [role=group] button").filter({ hasText: line.de }).click();
    await action(page).click();
  }
  await page.locator("[data-rp-try-build]").click();
  await expect(page.locator("[data-rp-tiles]")).toBeVisible();
});

test("the partner's line is heard in its recorded voice; sound can be turned off", async ({ page }) => {
  const clip = page.waitForRequest(/\/audio\/.+\.mp3/u);
  await startRolePlay(page, "en", "choose");
  await clip;
  await page.locator("[data-rp-sound]").click();
  await expect(page.locator("[data-rp-sound]")).toHaveAttribute("aria-pressed", "false");
});

test("read view: the word sheet of a verb opens the verb's page", async ({ page }) => {
  await page.goto(`/en/dialogues/${D.id}`);
  const words = page.locator("[data-word]");
  const link = page.locator("[data-word-verb-link]");
  const count = await words.count();
  for (let i = 0; i < count; i++) {
    await words.nth(i).click();
    if (await link.isVisible()) break;
    await page.keyboard.press("Escape");
  }
  await expect(link).toBeVisible();
  const href = await link.getAttribute("href");
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`), { timeout: 15_000 });
  await expect(page.locator("[data-verb-guide]")).toBeVisible();
});
