import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { installFakeKeyboard, shot } from "./helpers";

// Übersetzen: learn, then translate Farsi passages line by line, typed or spoken. Speech recognition is faked as in
// speak.spec.ts: it "hears" whatever the test put in window.__say.

const en = JSON.parse(readFileSync("messages/en.json", "utf8")).Translate;
const fa = JSON.parse(readFileSync("messages/fa.json", "utf8")).Translate;
const lesson = JSON.parse(readFileSync("data/translate/t01.json", "utf8")) as {
  passages: { id: string; reserve: boolean; lines: { de: string[] }[] }[];
};
const answers = new Map(lesson.passages.map((p) => [p.id, p.lines.map((l) => l.de[0])]));

const action = (page: Page) => page.locator("[data-action-button]");
const passage = (page: Page) => page.locator("[data-passage]");
const lines = (page: Page) => passage(page).locator("textarea");

async function fakeRecognition(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__say = null;
    class FakeRecognition {
      lang = "";
      interimResults = false;
      continuous = false;
      maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => {
          const text = w.__say as string | null;
          if (text) this.onresult?.({ results: [Object.assign([{ transcript: text }], { isFinal: true })] });
          else this.onerror?.({ error: "no-speech" });
          this.onend?.();
        }, 50);
      }
      stop() {}
      abort() {}
    }
    w.SpeechRecognition = w.webkitSpeechRecognition = FakeRecognition;
  });
}

async function fill(page: Page, texts: string[]) {
  for (let i = 0; i < texts.length; i++) await lines(page).nth(i).fill(texts[i]);
}

async function currentAnswers(page: Page): Promise<string[]> {
  const id = await passage(page).getAttribute("data-passage");
  return answers.get(id!)!;
}

test.describe("translation workshop", () => {
  test("lists the lessons", async ({ page }) => {
    await page.goto("/en/translate");
    await expect(page.locator("[data-translate-lessons] li")).toHaveCount(8);
  });

  test("teaches, checks with a score, explains mistakes and brings a failed text back", async ({ page }) => {
    await page.goto("/en/translate/t01");
    await expect(page.locator("[data-translate-learn]")).toBeVisible();
    await action(page).click(); // Start translating

    // Check stays disabled until every line has a translation.
    await expect(action(page)).toHaveAttribute("aria-disabled", "true");
    const first = await passage(page).getAttribute("data-passage");
    const right = await currentAnswers(page);
    await fill(page, [right[0], right[1], right[2].replace("einen", "ein")]);
    await action(page).click(); // Check
    await expect(page.locator("[data-passage-score]")).toBeVisible();
    await expect(page.locator("[data-problem=article]")).toBeVisible();
    await expect(page.locator("[data-line-result=failed]")).toHaveCount(1);
    await action(page).click(); // Next

    // The failed text comes back after the next ones, as a retry.
    await expect(passage(page)).not.toHaveAttribute("data-passage", first!);
    for (let k = 0; k < 4; k++) {
      if ((await passage(page).getAttribute("data-passage")) === first) break;
      await fill(page, await currentAnswers(page));
      await action(page).click();
      await expect(page.locator("[data-passage-score]")).toHaveAttribute("data-passage-score", "10");
      await action(page).click();
    }
    await expect(passage(page)).toHaveAttribute("data-passage", first!);
    await expect(passage(page).getByText(en.retry)).toBeVisible();
  });

  test("lets the learner say a line instead of typing it", async ({ page }) => {
    await fakeRecognition(page);
    await page.goto("/en/translate/t01");
    await action(page).click();
    const right = await currentAnswers(page);
    for (let i = 0; i < right.length; i++) {
      await page.evaluate((t) => ((window as unknown as { __say: string }).__say = t), right[i].replace(/[.!?,]/g, "").toLowerCase());
      await page.locator(`[data-mic="${i}"]`).click();
      await expect(lines(page).nth(i)).not.toHaveValue("");
    }
    await action(page).click();
    // Spoken: capital letters and punctuation are the recogniser's business, not the learner's.
    await expect(page.locator("[data-passage-score]")).toHaveAttribute("data-passage-score", "10");
  });

  test("works right to left in Persian, with German left to right", async ({ page }, testInfo) => {
    await page.goto("/fa/translate/t01");
    await expect(page.getByRole("heading", { name: fa.wordsTitle })).toBeVisible();
    await action(page).click();
    await expect(lines(page).first()).toHaveAttribute("dir", "ltr");
    await shot(page, testInfo, "translate", "fa", "question");
    const right = await currentAnswers(page);
    await fill(page, [right[0].toLowerCase(), right[1], right[2]]);
    await action(page).click();
    await expect(page.locator("[data-translate-diff]").first()).toBeVisible();
    await shot(page, testInfo, "translate", "fa", "checked");
  });
  test("translating is in focus mode; with the keyboard open nothing moves and ä ö ü ß stay on screen", async ({ page, isMobile }) => {
    test.skip(!isMobile, "an on-screen keyboard only exists on phones");
    await installFakeKeyboard(page, 290);
    await page.goto("/en/translate/t01");
    await expect(page.locator("header.app-header")).toBeVisible(); // learn step: a normal page
    await action(page).click(); // Start translating
    await expect(page.locator("header.app-header")).toBeHidden();
    await expect(page.locator("nav.app-bottom-nav")).toBeHidden();
    await expect(page.locator("[data-bottom-chrome]:visible")).toHaveCount(0);

    const first = lines(page).first();
    const chars = passage(page).locator("[role=group] button");
    const vh = page.viewportSize()!.height;
    await first.evaluate((el) => (el as HTMLTextAreaElement).blur());
    await page.waitForTimeout(400);
    const boxes = async () => ({
      first: (await first.boundingBox())!,
      chars: (await chars.first().boundingBox())!,
      button: (await action(page).boundingBox())!,
      scrollY: await page.evaluate(() => scrollY),
    });
    const before = await boxes();

    await first.focus();
    await expect(page.locator("html[data-keyboard]")).toHaveCount(1);
    await page.waitForTimeout(300);
    expect(await boxes()).toEqual(before);
    expect(before.chars.y + before.chars.height).toBeLessThanOrEqual(vh - 290); // the umlaut keys are above the keyboard
    expect(before.first.y + before.first.height).toBeLessThanOrEqual(vh - 290);

    await page.keyboard.type("Ich wohne in Wien", { delay: 10 });
    for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
    await chars.first().click(); // ä
    await expect(first).toBeFocused();
    await expect(first).toHaveValue(/ä/);
    expect(await boxes()).toEqual(before);

    // Enter goes line by line; on the last line it checks.
    const right = await currentAnswers(page);
    await first.fill(right[0]);
    await first.press("Enter");
    await expect(lines(page).nth(1)).toBeFocused();
    await lines(page).nth(1).fill(right[1]);
    await lines(page).nth(1).press("Enter");
    if ((await lines(page).count()) > 2) {
      await lines(page).nth(2).fill(right[2]);
      await lines(page).nth(2).press("Enter");
    }
    await expect(page.locator("[data-passage-score]")).toBeVisible();
    await expect(action(page)).toBeFocused();
  });
});
