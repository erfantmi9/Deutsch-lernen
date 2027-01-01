import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { expectClearOfBar, shot } from "./helpers";

// /today: one session of up to 34 questions, in a fixed order, resumed on the same day, with every answer in the stores
// of the other screens. Speech recognition is faked: it "hears" the sentence on screen.

const M = { en: JSON.parse(readFileSync("messages/en.json", "utf8")), fa: JSON.parse(readFileSync("messages/fa.json", "utf8")) };
type Ex = { id: string; type: string; answer: string };
const EXERCISES: Record<string, Ex> = Object.fromEntries(
  readdirSync("data/grammar/exercises", { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => JSON.parse(readFileSync(`data/grammar/exercises/${f}`, "utf8")) as Ex[])
    .map((e) => [e.id, e]),
);
const DUE = ["noun:kopf", "noun:hand", "adjective:rot"];

interface Q { part: string; kind: string; id: string; lesson: number | null }
interface Saved { lesson: number; earlier: number | null; questions: Q[]; answered: number; finished?: true }
const state = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`deutsch-learner:${k}`) ?? "null")?.state ?? null, key);
const session = async (page: Page): Promise<Saved | null> => (await state(page, "course"))?.session ?? null;
const body = (page: Page) => page.locator("[data-today-question]");
const action = (page: Page) => page.locator("[data-action-button]");
const count = (page: Page) => page.locator("[data-today-count] [dir=ltr]");

async function seed(page: Page, lesson: number, due: readonly string[] = DUE) {
  await page.addInitScript(
    ({ lesson, due }) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      const cards = Object.fromEntries(due.map((id) => [id, { id, ease: 2.5, interval: 1, reps: 1, lapses: 0, due: "2024-01-02", added: "2024-01-01", last: "2024-01-01" }]));
      localStorage.setItem("deutsch-learner:srs", JSON.stringify({ state: { cards, log: {}, newPerDay: 10 }, version: 1 }));
      localStorage.setItem("deutsch-learner:course", JSON.stringify({ state: { lesson, earlierChoice: null, session: null, finished: {} }, version: 1 }));
    },
    { lesson, due },
  );
}

async function speech(page: Page, kind: "hears" | "none") {
  await page.addInitScript((kind) => {
    const w = window as unknown as Record<string, unknown>;
    if (kind === "none") {
      delete w.SpeechRecognition;
      delete w.webkitSpeechRecognition;
      delete w.MediaRecorder;
      return;
    }
    class Fake {
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => {
          const transcript = document.querySelector("[data-speak-sentence]")!.textContent;
          this.onresult?.({ results: [Object.assign([{ transcript }], { isFinal: true })] });
          this.onend?.();
        }, 50);
      }
      stop() {}
      abort() {}
    }
    w.SpeechRecognition = w.webkitSpeechRecognition = Fake;
  }, kind);
}

/** Answers the question on screen and goes on to the next. `id` is known for grammar only, where the answer is typed. */
async function answerOne(page: Page, look?: (kind: string) => Promise<void>) {
  const kind = (await body(page).getAttribute("data-today-question"))!;
  const before = await count(page).innerText();
  if (kind === "review") {
    const articles = page.locator("[data-review-answer]").getByRole("button", { name: /^(der|die|das) \(/ });
    if (await articles.count()) await articles.first().click();
    else await action(page).click();
    await look?.(kind);
    await page.locator("[data-grade=hard]").click(); // allowed after a right and a wrong article
  } else {
    if (kind === "article") await page.keyboard.press("1");
    if (kind === "word") await page.locator("[data-option]").first().click();
    if (kind === "grammar") {
      const field = page.locator("main form input");
      if (await field.count()) {
        await field.fill("xyz");
        await action(page).click();
      } else await page.locator("main form [role=group] button").first().click();
      await expect(page.locator("main .feedback-success, main .feedback-error")).toBeVisible();
    }
    if (kind === "sentence") {
      await expect(page.locator("[data-sentence-step=listen]")).toBeVisible();
      await expect(page.locator("[data-speak-sentence]")).toBeHidden();
      await action(page).click();
      await expect(page.locator("[data-speak-sentence]")).toBeVisible();
      await action(page).click(); // speak
      await expect(page.locator("main .feedback-success")).toBeVisible();
    }
    await look?.(kind);
    await expect(action(page)).toBeEnabled();
    await action(page).click();
  }
  // Gone on: another number, or the end screen.
  await expect(async () => {
    const done = await page.locator("[data-today-done]").count();
    expect(done === 1 || (await count(page).innerText()) !== before).toBe(true);
  }).toPass();
  return kind;
}

const open = async (page: Page, locale: string) => {
  await page.goto(`/${locale}/today`);
  await expect(body(page)).toHaveAttribute("data-today-question", /.+/);
};

for (const locale of ["en", "fa"] as const) {
  test.describe(`today (${locale})`, () => {
    const T = M[locale].Today;

    test("a whole session from the home page: order, progress, saved answers, done", async ({ page }, testInfo: TestInfo) => {
      test.setTimeout(120_000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await seed(page, 3);
      await speech(page, "hears");
      await page.goto(`/${locale}`);
      await page.locator("a[data-hero-cta]").click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/today$`));
      await expect(body(page)).toHaveAttribute("data-today-question", "review");
      await expect(page.locator("header.app-header")).toBeHidden(); // focus mode
      const total = 3 + 5 + 10 + 6 + 3;
      await expect(count(page)).toHaveText(`1 / ${total}`);

      const seen = new Set<string>();
      const kinds: string[] = [];
      for (let i = 0; i < total; i++) {
        const now = (await body(page).getAttribute("data-today-question"))!;
        if (!seen.has(now)) await shot(page, testInfo, "today", locale, `${seen.size + 1}-${now}-a`);
        kinds.push(
          await answerOne(page, async (kind) => {
            if (seen.has(kind)) return;
            seen.add(kind);
            // The result is not behind the fixed bar.
            if (kind !== "review") await expectClearOfBar(page, page.locator("main [role=status] .feedback-success, main [role=status] .feedback-error").first());
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
            await page.waitForTimeout(400); // the picture, not the animation
            await shot(page, testInfo, "today", locale, `${seen.size}-${kind}-b`);
          }),
        );
      }
      const times = (n: number, k: string) => Array<string>(n).fill(k);
      expect(kinds).toEqual([
        ...times(3, "review"), ...times(5, "article"), ...times(5, "grammar"), ...times(5, "word"),
        ...times(3, "grammar"), ...times(3, "word"), ...times(3, "sentence"),
      ]);
      await expect(page.locator("[data-today-done]")).toContainText(T.doneTitle);
      await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", String(total));
      await shot(page, testInfo, "today", locale, "9-done");

      // Everything is where the other screens keep it.
      const s = (await session(page))!;
      expect(s).toMatchObject({ lesson: 3, earlier: 1, answered: total, finished: true });
      expect((await state(page, "course")).finished).toEqual({ "3": 1, "1": 1 });
      const srs = await state(page, "srs");
      for (const id of DUE) expect(srs.cards[id].reps, id).toBe(2);
      const results = JSON.stringify((await state(page, "grammar")).results);
      const wrong = (await state(page, "grammar")).wrongIds;
      for (const q of s.questions.filter((q) => q.kind === "grammar")) {
        expect(results.length).toBeGreaterThan(2);
        if (EXERCISES[q.id].type !== "choice") expect(JSON.stringify(wrong), q.id).toContain(q.id); // "xyz"
      }
      const daily = (await state(page, "quiz")).daily;
      expect(JSON.stringify(daily)).toContain(s.questions.find((q) => q.kind === "article")!.id);
      for (const q of s.questions.filter((q) => q.kind === "sentence")) expect((await state(page, "speak")).speakPassed).toContain(q.id);

      await page.reload();
      await expect(page.locator("[data-today-done]")).toBeVisible();
      await page.locator("[data-today-done] a").click();
      await expect(page.locator("a[data-hero-cta]")).toContainText(T.home.summary);
      expect(errors).toEqual([]);
    });

    test("leaving and coming back continues; another class lesson replaces only the open questions", async ({ page }) => {
      await seed(page, 3, ["adjective:rot"]);
      await open(page, locale);
      for (let i = 0; i < 8; i++) await answerOne(page); // 1 card, 5 articles, 2 grammar
      const before = (await session(page))!;
      expect(before.answered).toBe(8);

      await page.reload();
      await expect(count(page)).toHaveText(/^9 \//);
      expect((await session(page))!.questions).toEqual(before.questions);

      await page.goto(`/${locale}`);
      await expect(page.locator("a[data-hero-cta]")).toContainText(T.home.resume);
      await page.locator("[data-class-lesson]").selectOption("5");
      await page.locator("a[data-hero-cta]").click();
      await expect(count(page)).toHaveText(/^9 \//);
      await answerOne(page);
      const after = (await session(page))!;
      expect(after.lesson).toBe(5);
      expect(after.questions.slice(0, 8)).toEqual(before.questions.slice(0, 8));
      const rest = after.questions.slice(8).filter((q) => q.part === "lesson" || q.part === "dialogue");
      expect(rest).toHaveLength(3 + 5 + 3);
      expect(new Set(rest.map((q) => q.lesson))).toEqual(new Set([5]));
    });
  });
}

test("without a class lesson there is only the lesson to choose; choosing one starts", async ({ page }) => {
  await page.goto("/en/today");
  await expect(page.locator("[data-class-lesson]")).toBeEnabled();
  await expect(page.getByText(M.en.Today.pickTitle)).toBeVisible();
  await page.locator("[data-class-lesson]").selectOption("1");
  await expect(body(page)).toHaveAttribute("data-today-question", "article");
  await expect(count(page)).toHaveText("1 / 18"); // no card due, no earlier lesson
  expect(await session(page)).toBeNull(); // nothing is saved before the first answer
});

test("the earlier lesson can be chosen", async ({ page }) => {
  await seed(page, 4, []);
  await page.goto("/en");
  await page.locator("[data-earlier-lesson]").selectOption("2");
  await open(page, "en");
  await answerOne(page);
  const s = (await session(page))!;
  expect(s.earlier).toBe(2);
  expect(s.questions.filter((q) => q.part === "earlier").every((q) => q.lesson === 2)).toBe(true);
});

test("a double tap answers once and skips nothing", async ({ page }) => {
  await seed(page, 1, []);
  await open(page, "en");
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  await expect(action(page)).toBeEnabled();
  await action(page).dblclick();
  await expect(count(page)).toHaveText("2 / 18");
  expect((await session(page))!.answered).toBe(1);
});

test("without a microphone the sentences can be finished, and nothing counts as said", async ({ page }) => {
  await seed(page, 1, []);
  await speech(page, "none");
  await open(page, "en");
  for (let i = 0; i < 15; i++) await answerOne(page);
  for (let i = 0; i < 3; i++) {
    await expect(page.locator("[data-sentence-step=listen]")).toBeVisible();
    await action(page).click();
    await expect(page.getByText(M.en.Today.sayAlone)).toBeVisible();
    await action(page).click();
  }
  await expect(page.locator("[data-today-done]")).toBeVisible();
  expect((await state(page, "speak"))?.speakPassed ?? []).toEqual([]);
});
