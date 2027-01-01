import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { expectClearOfBar, shot } from "./helpers";

// Review (spaced repetition). The deck is seeded in localStorage (stores/srsStore.ts, "deutsch-learner:srs", v1).

const M = { en: JSON.parse(readFileSync("messages/en.json", "utf8")), fa: JSON.parse(readFileSync("messages/fa.json", "utf8")) };
const action = (page: Page) => page.locator("[data-action-button]");
const bar = (page: Page) => action(page).locator("xpath=ancestor::*[@data-bottom-chrome]");
const liveRegions = (page: Page) => page.evaluate(() => document.querySelectorAll("[role=status], [aria-live=polite], [aria-live=assertive]").length);
const answerBox = (page: Page) => page.locator("[data-review-answer]");
const docBox = (page: Page, sel: string) =>
  page.locator(sel).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top + window.scrollY, height: r.height };
  });

// The nouns with the longest answers: word, plural, translation and example together.
type Noun = { id: string; word: string; plural: string; pluralOnly?: true; example: Record<string, string> };
const LONG_NOUNS = readdirSync("data/vocab/a1")
  .flatMap((f) => JSON.parse(readFileSync(`data/vocab/a1/${f}`, "utf8")) as Noun[])
  .filter((n) => "article" in n && !n.pluralOnly)
  .sort((a, b) => b.example.de.length + b.example.fa.length + b.word.length - (a.example.de.length + a.example.fa.length + a.word.length))
  .slice(0, 10);

// Cards without an article: the answer opens with "Show answer". Noun cards ask for der/die/das first (tests at the end).
const IDS = ["adjective:rot", "adverb:heute", "preposition:mit"];

async function seedDeck(page: Page, deck: readonly string[] = IDS) {
  await page.addInitScript((ids) => {
    if (sessionStorage.getItem("seeded")) return;
    const cards = Object.fromEntries(ids.map((id) => [id, { id, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: "2024-01-01", added: "2024-01-01" }]));
    localStorage.setItem("deutsch-learner:srs", JSON.stringify({ state: { cards, log: {}, newPerDay: 10 }, version: 1 }));
    sessionStorage.setItem("seeded", "1");
  }, deck);
}

async function startSession(page: Page, locale: "en" | "fa") {
  await seedDeck(page);
  await page.goto(`/${locale}/review`);
  await page.getByRole("button", { name: M[locale].Review.start }).click();
  await expect(action(page)).toHaveText(M[locale].Review.showAnswer);
}

function reviewTests(locale: "en" | "fa", tag: string) {
  const r = M[locale].Review;

  test(`one persistent bar button: Show answer -> Good, grades in the bar, focus kept, one live region${tag}`, async ({ page }, testInfo) => {
    await startSession(page, locale);
    expect(await liveRegions(page)).toBe(1);
    await expect(bar(page).locator("[data-grade]")).toHaveCount(3);
    for (const g of ["again", "hard", "easy"]) {
      await expect(bar(page).locator(`[data-grade=${g}]`)).toHaveAttribute("aria-disabled", "true");
      await expect(bar(page).locator(`[data-grade=${g}]`)).toContainText(/[0-9۰-۹]/); // preview interval
    }
    await shot(page, testInfo, "review", locale, `1-front${tag}`);
    const before = await docBox(page, "[data-review-answer]");
    const handle = await action(page).elementHandle();

    await action(page).click();
    await expect(action(page)).toContainText(r.grades.good);
    await expect(action(page)).toBeFocused();
    expect(await action(page).elementHandle().then((h) => h!.evaluate((el, old) => el === old, handle))).toBe(true); // same node
    for (const g of ["again", "hard", "easy"]) await expect(bar(page).locator(`[data-grade=${g}]`)).toHaveAttribute("aria-disabled", "false");
    const after = await docBox(page, "[data-review-answer]");
    expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
    await expectClearOfBar(page, answerBox(page));
    await expect(bar(page).locator("[role=status]")).toContainText(r.answerStatus.replace("{answer}", "").trim());
    expect(await liveRegions(page)).toBe(1);
    await shot(page, testInfo, "review", locale, `2-answer${tag}`);

    // Grading with a secondary button: focus moves to the persistent primary, never to body.
    await bar(page).locator("[data-grade=hard]").click();
    await expect(action(page)).toHaveText(r.showAnswer);
    await expect(action(page)).toBeFocused();
    await expect(bar(page).locator("[role=status]")).toHaveText(r.progress.replace("{current}", "2").replace("{total}", "3"));

    // Grading with the primary (Good) keeps focus on it.
    await action(page).click();
    await action(page).click();
    await expect(action(page)).toHaveText(r.showAnswer);
    await expect(action(page)).toBeFocused();
    expect(await liveRegions(page)).toBe(1);

    // Last card -> summary: heading focused, a clear next step.
    await action(page).click();
    await action(page).click();
    const heading = page.getByRole("heading", { level: 1, name: r.summaryTitle });
    await expect(heading).toBeFocused();
    await expect(page.locator("[data-summary-next]")).toHaveText(r.addWords); // nothing else due
    await expect(page.getByRole("button", { name: r.backToOverview })).toBeVisible();
    await expect(action(page)).toHaveCount(0);
    await shot(page, testInfo, "review", locale, `3-summary${tag}`);
  });

  test(`"Back to overview" mid-session asks first${tag}`, async ({ page }) => {
    await startSession(page, locale);
    await action(page).click();
    await action(page).click(); // Good
    await page.getByRole("button", { name: r.backToOverview }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: M[locale].Ui.leaveAction }).click();
    await expect(page.getByRole("button", { name: r.start })).toBeVisible();
    await expect(action(page)).toHaveCount(0);
  });

  test(`signed out: keeping the deck means signing up or in; no file export or import${tag}`, async ({ page }, testInfo) => {
    await seedDeck(page);
    await page.goto(`/${locale}/review`);
    await expect(page.getByRole("button", { name: r.start })).toBeVisible();
    const save = page.locator("[data-save]");
    await expect(save).toContainText(r.saveSignedOut);
    const back = encodeURIComponent(`/${locale}/review`);
    await expect(save.getByRole("link", { name: r.saveSignup })).toHaveAttribute("href", `/${locale}/login?mode=signup&callbackUrl=${back}`);
    await expect(save.getByRole("link", { name: r.saveLogin })).toHaveAttribute("href", `/${locale}/login?callbackUrl=${back}`);
    await expect(page.locator("input[type=file]")).toHaveCount(0);
    await save.scrollIntoViewIfNeeded();
    await shot(page, testInfo, "review", locale, `4-save${tag}`);
  });

  test(`Reset asks first; its status shows under the button${tag}`, async ({ page }) => {
    await seedDeck(page);
    await page.goto(`/${locale}/review`);
    await expect(page.getByRole("button", { name: r.start })).toBeVisible();
    expect(await liveRegions(page)).toBe(1);
    const status = page.locator("[role=status]");
    await page.getByRole("button", { name: r.reset }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: r.resetCancel }).click();
    await expect(page.getByRole("button", { name: r.start })).toBeVisible();
    await page.getByRole("button", { name: r.reset }).click();
    await dialog.getByRole("button", { name: M[locale].Ui.resetAction }).click();
    await expect(status).toHaveText(r.resetDone);
    await expect(page.getByRole("heading", { name: r.emptyDeckTitle })).toBeVisible();
  });
}

for (const locale of ["en", "fa"] as const) {
  test.describe(`review (${locale})`, () => reviewTests(locale, ""));
  test.describe(`review at 1366x650 (${locale})`, () => {
    test.use({ viewport: { width: 1366, height: 650 } });
    test.beforeEach(({ isMobile }) => test.skip(isMobile, "desktop size: run once, in the desktop project"));
    reviewTests(locale, "-1366x650");
  });
}

// ---------- noun cards: the article first ----------

const candy = (page: Page) => page.locator("[data-review-answer] button.candy");
const gradeKey = (page: Page, g: string) => (g === "good" ? action(page) : bar(page).locator(`[data-grade=${g}]`));
const savedCard = (page: Page, id: string) =>
  page.evaluate((cid) => JSON.parse(localStorage.getItem("deutsch-learner:srs")!).state.cards[cid], id);

async function startNouns(page: Page, locale: "en" | "fa", deck: readonly string[]) {
  await seedDeck(page, deck);
  await page.goto(`/${locale}/review`);
  await page.getByRole("button", { name: M[locale].Review.start }).click();
}

for (const locale of ["en", "fa"] as const) {
  const r = M[locale].Review;
  test.describe(`review: the article first (${locale})`, () => {
    test("nothing gives the article away before the choice", async ({ page }, testInfo) => {
      await startNouns(page, locale, ["noun:kopf"]);
      await expect(candy(page)).toHaveCount(3);
      const cardBox = page.getByRole("region", { name: r.cardAria });
      await expect(cardBox.locator("bdi").first()).toHaveText("Kopf");
      const speak = cardBox.locator("[data-speak-button]");
      for (const attr of ["aria-label", "title"]) {
        const label = await speak.getAttribute(attr);
        expect(label).toContain("Kopf");
        expect(label).not.toMatch(/\b(der|die|das)\b/);
      }
      // No text or attribute on the whole page pairs the noun with an article, and nothing is coloured by one.
      const leaks = await page.evaluate(() =>
        [...document.querySelectorAll("body *:not(script)")].flatMap((el) => {
          const own = [...el.attributes].map((a) => a.value);
          return [...own, el.closest("script") ? "" : (el as HTMLElement).innerText ?? ""].filter((v) => /\b(der|die|das)\s+Kopf|Köpfe/i.test(v));
        }),
      );
      expect(leaks).toEqual([]);
      await expect(cardBox.locator(".text-der, .text-die, .text-das")).toHaveCount(0);
      await expect(action(page)).toHaveAttribute("aria-disabled", "true");
      await expect(bar(page).locator("[role=status]")).toContainText(r.articleChoose);
      expect(await liveRegions(page)).toBe(1);
      for (let i = 0; i < 3; i++) expect((await candy(page).nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expectClearOfBar(page, candy(page).first());
      await shot(page, testInfo, "review", locale, "5-article-ask");
    });

    test("what is spoken before the choice is the noun alone", async ({ page }) => {
      await page.addInitScript(() => {
        const spoken: string[] = [];
        (window as unknown as { spoken: string[] }).spoken = spoken;
        const voice = { lang: "de-DE", name: "Test", default: true, localService: true, voiceURI: "test" };
        const synth = Object.assign(new EventTarget(), {
          speaking: false,
          pending: false,
          paused: false,
          getVoices: () => [voice],
          speak: (u: { text: string }) => void spoken.push(u.text),
          cancel() {},
          pause() {},
          resume() {},
        });
        Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
        class Utterance extends EventTarget {
          voice: unknown = null;
          lang = "";
          rate = 1;
          constructor(public text: string) {
            super();
          }
        }
        Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Utterance, configurable: true });
      });
      await startNouns(page, locale, ["noun:kopf"]);
      const speak = page.locator("[data-review-answer]").locator("xpath=preceding-sibling::*").locator("[data-speak-button]");
      await speak.click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken)).toEqual(["Kopf"]);
      await candy(page).first().click();
      await speak.click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken.at(-1))).toBe("der Kopf");
    });

    test("a wrong article leaves only Again and Hard", async ({ page }, testInfo) => {
      await startNouns(page, locale, ["noun:kopf"]);
      const before = await docBox(page, "[data-review-answer]");
      await candy(page).nth(1).click(); // die
      const verdict = page.locator("[data-article-verdict]");
      await expect(verdict).toContainText(r.articleWrong);
      await expect(verdict.locator("bdi")).toHaveText("der Kopf");
      await expect(verdict.locator(".text-der")).toHaveText("der");
      await expect(answerBox(page)).toContainText("die Köpfe");
      await expect(answerBox(page)).toContainText("Der Kopf tut weh.");
      for (const g of ["again", "hard"]) await expect(gradeKey(page, g)).toHaveAttribute("aria-disabled", "false");
      for (const g of ["good", "easy"]) await expect(gradeKey(page, g)).toHaveAttribute("aria-disabled", "true");
      await expect(gradeKey(page, "again")).toBeFocused();
      await expect(bar(page).locator("[role=status]")).toContainText("der Kopf");
      const after = await docBox(page, "[data-review-answer]");
      expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
      await shot(page, testInfo, "review", locale, "6-article-wrong");

      // Neither the buttons nor the keys of Good and Easy do anything.
      await gradeKey(page, "good").click({ force: true });
      await gradeKey(page, "easy").click({ force: true });
      await page.keyboard.press("3");
      await page.keyboard.press("4");
      await expect(verdict).toBeVisible();
      expect((await savedCard(page, "noun:kopf")).last).toBeUndefined();

      await gradeKey(page, "hard").click();
      await expect(page.getByRole("heading", { level: 1, name: r.summaryTitle })).toBeVisible();
      expect(await savedCard(page, "noun:kopf")).toMatchObject({ reps: 1, interval: 1 });
    });

    test("a right article allows every grade", async ({ page }, testInfo) => {
      await startNouns(page, locale, ["noun:kopf"]);
      await candy(page).first().click();
      await expect(page.locator("[data-article-verdict]")).toContainText(r.articleRight);
      for (const g of ["again", "hard", "good", "easy"]) await expect(gradeKey(page, g)).toHaveAttribute("aria-disabled", "false");
      await expect(action(page)).toBeFocused();
      await shot(page, testInfo, "review", locale, "7-article-right");
      await action(page).click();
      expect(await savedCard(page, "noun:kopf")).toMatchObject({ reps: 1, interval: 2 });
    });

    test("keyboard: one key press chooses the article or grades, never both", async ({ page }) => {
      await startNouns(page, locale, ["noun:arm", "noun:kopf"]);
      await expect(candy(page)).toHaveCount(3);
      const status = bar(page).locator("[role=status]");
      const at = (n: number) => r.progress.replace("{current}", String(n)).replace("{total}", "2");

      // Held down: chooses the article (der Arm), the repeats do not grade.
      await page.keyboard.down("1");
      for (let i = 0; i < 4; i++) await page.keyboard.down("1");
      await page.keyboard.up("1");
      await expect(page.locator("[data-article-verdict]")).toContainText(r.articleRight);
      expect((await savedCard(page, "noun:arm")).last).toBeUndefined();

      // Grading does not choose the next card's article, held down or not.
      await page.keyboard.down("3");
      await page.keyboard.down("3");
      await page.keyboard.up("3");
      await expect(status).toContainText(at(2));
      await expect(candy(page)).toHaveCount(3);
      expect(await savedCard(page, "noun:arm")).toMatchObject({ reps: 1, interval: 2 });

      // Enter held on an article button: focus moves to the grade, which the repeats must not press.
      await candy(page).first().focus();
      await page.keyboard.down("Enter");
      for (let i = 0; i < 3; i++) await page.keyboard.down("Enter");
      await page.keyboard.up("Enter");
      await expect(page.locator("[data-article-verdict]")).toBeVisible();
      expect((await savedCard(page, "noun:kopf")).last).toBeUndefined();
      await page.keyboard.press("4");
      await expect(page.getByRole("heading", { level: 1, name: r.summaryTitle })).toBeVisible();
    });

    test("plural-only nouns and other cards skip the step", async ({ page }) => {
      await startNouns(page, locale, ["adjective:rot", "noun:eltern"]);
      await expect(action(page)).toHaveText(r.showAnswer);
      await expect(candy(page)).toHaveCount(0);
      await page.keyboard.press("Space");
      await page.keyboard.press("3");
      await expect(page.getByRole("region", { name: r.cardAria })).toContainText("die Eltern");
      await expect(candy(page)).toHaveCount(0);
      await expect(action(page)).toHaveText(r.showAnswer);
      await expect(action(page)).toHaveAttribute("aria-disabled", "false");
    });

    test("long nouns: choosing moves nothing", async ({ page }) => {
      const deck = LONG_NOUNS.map((n) => `noun:${n.id}`);
      await startNouns(page, locale, deck);
      for (let i = 0; i < deck.length; i++) {
        await expect(candy(page)).toHaveCount(3);
        const before = await docBox(page, "[data-review-answer]");
        await candy(page).first().click();
        const after = await docBox(page, "[data-review-answer]");
        const noun = await page.locator("[data-article-verdict] bdi").innerText();
        expect(Math.abs(after.top - before.top), noun).toBeLessThanOrEqual(1);
        expect(Math.abs(after.height - before.height), noun).toBeLessThanOrEqual(1);
        await gradeKey(page, "hard").click();
      }
    });
  });
}

test("?start=1 (the review step of the home path) opens the first card; without due cards the page is as always", async ({ page }) => {
  await page.goto("/en/review?start=1");
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.locator("[data-review-answer]")).toHaveCount(0);
  await seedDeck(page);
  await page.reload();
  await expect(action(page)).toHaveText(M.en.Review.showAnswer);
});
