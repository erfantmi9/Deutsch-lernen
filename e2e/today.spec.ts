import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { expectClearOfBar, shot } from "./helpers";

// /today: one session of up to 34 questions in a fixed order, resumed on the same day; extra rounds; the skip test, with every answer in the stores
// of the other screens. Speech recognition is faked: it "hears" the sentence on screen.

const M = { en: JSON.parse(readFileSync("messages/en.json", "utf8")), fa: JSON.parse(readFileSync("messages/fa.json", "utf8")) };
type Ex = { id: string; type: string; answer: string; sentenceDe: string; options?: string[]; prompt: Record<string, string> };
const EXERCISES: Record<string, Ex> = Object.fromEntries(
  readdirSync("data/grammar/exercises", { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => JSON.parse(readFileSync(`data/grammar/exercises/${f}`, "utf8")) as Ex[])
    .map((e) => [e.id, e]),
);
const DUE = ["noun:kopf", "noun:hand", "adjective:rot"];

interface Q { part: string; kind: string; id: string; unit: number | null }
interface Saved { unit: number | null; questions: Q[]; answered: number; finished?: true }
const state = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`deutsch-learner:${k}`) ?? "null")?.state ?? null, key);
const session = async (page: Page): Promise<Saved | null> => (await state(page, "course"))?.session ?? null;
const body = (page: Page) => page.locator("[data-today-question]");
const action = (page: Page) => page.locator("[data-action-button]");
const count = (page: Page) => page.locator("[data-today-count] [dir=ltr]");

interface Place { unit: number | null; completed: number[]; finished?: Record<string, number> }

async function seed(page: Page, place: Place, due: readonly string[] = DUE) {
  await page.addInitScript(
    ({ place, due }) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      const cards = Object.fromEntries(due.map((id) => [id, { id, ease: 2.5, interval: 1, reps: 1, lapses: 0, due: "2024-01-02", added: "2024-01-01", last: "2024-01-01" }]));
      localStorage.setItem("deutsch-learner:srs", JSON.stringify({ state: { cards, log: {}, newPerDay: 10 }, version: 1 }));
      localStorage.setItem("deutsch-learner:course", JSON.stringify({ state: { finished: {}, ...place, session: null, extra: null }, version: 2 }));
    },
    { place, due },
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

const norm = (x: string) => x.replace(/\s+/g, " ").trim();
type Word = { word?: string; text?: string; translations: Record<string, string> };
/** German front (without article) -> its meanings. */
const MEANINGS = new Map<string, Set<string>>();
for (const f of readdirSync("data/vocab/a1")) {
  for (const w of JSON.parse(readFileSync(`data/vocab/a1/${f}`, "utf8")) as Word[]) {
    const front = norm(w.word ?? w.text ?? "");
    MEANINGS.set(front, new Set([...(MEANINGS.get(front) ?? []), ...Object.values(w.translations)]));
  }
}

/** One question of the skip test, answered right or wrong on purpose. */
async function answerTest(page: Page, right: boolean) {
  const before = await count(page).innerText();
  if ((await body(page).getAttribute("data-today-question")) === "grammar") {
    const prompt = norm(await page.locator("main form .card-hero p").nth(1).innerText());
    const shown = norm(await page.locator("main form p[lang=de]").first().innerText());
    const ex = Object.values(EXERCISES).find((e) => norm(e.sentenceDe.replace("___", "")) === shown && Object.values(e.prompt).map(norm).includes(prompt))!;
    expect(ex, shown).toBeDefined();
    if (ex.type === "choice") {
      const pick = right ? ex.answer : ex.options!.find((o) => o !== ex.answer)!;
      await page.locator("main form [role=group] button").getByText(pick, { exact: true }).click();
    } else {
      await page.locator("main form input").fill(right ? ex.answer : "xyz");
      await action(page).click();
    }
  } else {
    const front = norm(await page.locator("main .card-hero [lang=de]").last().innerText()).replace(/^(der|die|das) /, "");
    const meanings = MEANINGS.get(front);
    expect(meanings, front).toBeDefined();
    const options = (await page.locator("[data-option] span[lang]").allInnerTexts()).map(norm);
    await page.locator("[data-option]").nth(options.findIndex((o) => meanings!.has(o) === right)).click();
  }
  await expect(page.locator("main [role=status]").locator(right ? ".feedback-success" : ".feedback-error")).toBeVisible();
  await action(page).click();
  await expect(async () => {
    expect((await page.locator("[data-today-done]").count()) === 1 || (await count(page).innerText()) !== before).toBe(true);
  }).toPass();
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
      await seed(page, { unit: 3, completed: [1, 2], finished: { 3: 2 } });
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
      expect(s).toMatchObject({ unit: 3, answered: total, finished: true });
      for (const q of s.questions.filter((q) => q.part === "earlier")) expect([1, 2]).toContain(q.unit);
      // The third session of unit 3: unit 4 is next.
      expect(await state(page, "course")).toMatchObject({ unit: 4, completed: [1, 2, 3], finished: { "3": 3 } });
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
      await page.locator("[data-today-done] a.btn-primary").click();
      await expect(page.locator("[data-today]")).toHaveAttribute("data-state", "done");
      await expect(page.locator("[data-unit='3']")).toHaveAttribute("data-state", "done");
      await page.locator("[data-one-more]").click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/today\\?unit=4$`));
      await expect(count(page)).toHaveText(/^1 \//);
      expect(errors).toEqual([]);
    });

    test("leaving and coming back continues; a skipped unit replaces only the open questions", async ({ page }) => {
      await seed(page, { unit: 3, completed: [1, 2] }, ["adjective:rot"]);
      await open(page, locale);
      for (let i = 0; i < 8; i++) await answerOne(page); // 1 card, 5 articles, 2 grammar
      const before = (await session(page))!;
      expect(before.answered).toBe(8);

      await page.reload();
      await expect(count(page)).toHaveText(/^9 \//);
      expect((await session(page))!.questions).toEqual(before.questions);

      // Unit 3 is completed meanwhile (skip test): the rest of the session is about unit 4.
      await page.evaluate(() => {
        const key = "deutsch-learner:course";
        const saved = JSON.parse(localStorage.getItem(key)!);
        Object.assign(saved.state, { unit: 4, completed: [1, 2, 3] });
        localStorage.setItem(key, JSON.stringify(saved));
      });
      await page.goto(`/${locale}`);
      await expect(page.locator("a[data-hero-cta]")).toContainText(T.home.resume);
      await page.locator("a[data-hero-cta]").click();
      await expect(count(page)).toHaveText(/^9 \//);
      await answerOne(page);
      const after = (await session(page))!;
      expect(after.unit).toBe(4);
      expect(after.questions.slice(0, 8)).toEqual(before.questions.slice(0, 8));
      const rest = after.questions.slice(8).filter((q) => q.part === "unit" || q.part === "dialogue");
      expect(rest).toHaveLength(3 + 5 + 3);
      expect(new Set(rest.map((q) => q.unit))).toEqual(new Set([4]));
    });

    for (const pass of [true, false]) {
      test(`skip test from the unit list: ${pass ? "8 of 10 complete" : "7 of 10 do not complete"} the unit`, async ({ page }, testInfo) => {
        test.setTimeout(60_000);
        await seed(page, { unit: 1, completed: [] }, []);
        await page.goto(`/${locale}`);
        await page.locator("[data-unit='1'] summary").click();
        await page.locator("[data-unit='1'] [data-unit-skip]").click();
        await expect(count(page)).toHaveText("1 / 10");
        for (let i = 0; i < 10; i++) await answerTest(page, i >= (pass ? 2 : 3));
        await expect(page.locator("[data-today-done]")).toHaveAttribute("data-today-done", pass ? "passed" : "failed");
        await shot(page, testInfo, "today", locale, `test-${pass ? "passed" : "failed"}`);
        // Today's session is still to do, for the unit that is current now.
        await page.locator("[data-today-done] a.btn-primary").click();
        await expect(page.locator("a[data-hero-cta]")).toContainText(T.home.start);
        await expect(page.locator("[data-unit='1']")).toHaveAttribute("data-state", pass ? "done" : "current");
        await expect(page.locator("[data-unit='2']")).toHaveAttribute("data-state", pass ? "current" : "open");
      });
    }
  });
}

test("a new user starts right away with unit 1; nothing is saved before the first answer", async ({ page }) => {
  await open(page, "en");
  await expect(body(page)).toHaveAttribute("data-today-question", "article");
  await expect(count(page)).toHaveText("1 / 24"); // no card due; the repeated part is unit 1 as well
  await expect(page.locator("main select")).toHaveCount(0);
  expect(await session(page)).toBeNull();
  await answerOne(page);
  const s = (await session(page))!;
  expect(s.unit).toBe(1);
  expect(s.questions.filter((q) => q.part === "earlier").map((q) => q.unit)).toEqual([1, 1, 1, 1, 1, 1]);
});

test("practising another unit is saved apart and does not move the path", async ({ page }) => {
  test.setTimeout(90_000);
  await seed(page, { unit: 2, completed: [1], finished: { "1": 3, "2": 2 } }, []);
  await speech(page, "hears");
  await page.goto("/en");
  await page.locator("[data-unit='5'] summary").click();
  await page.locator("[data-unit='5'] [data-unit-practise]").click();
  await expect(count(page)).toHaveText("1 / 24");
  for (let i = 0; i < 7; i++) await answerOne(page);
  await page.reload(); // an extra round continues too
  await expect(count(page)).toHaveText("8 / 24");
  for (let i = 7; i < 24; i++) await answerOne(page);
  await expect(page.locator("[data-today-done]")).toBeVisible();
  const course = await state(page, "course");
  expect(course).toMatchObject({ unit: 2, completed: [1], finished: { "1": 3, "2": 2 }, session: null });
  expect(course.extra).toMatchObject({ unit: 5, answered: 24, finished: true });
  await page.locator("[data-one-more]").click(); // the same address: a fresh round, with the words just missed as cards
  await expect(count(page)).toHaveText(/^1 \/ /);
  await page.goto("/en");
  await expect(page.locator("a[data-hero-cta]")).toContainText(M.en.Today.home.start);
});

test("after unit 12 a session mixes the units", async ({ page }) => {
  await seed(page, { unit: null, completed: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }, []);
  await open(page, "en");
  await expect(count(page)).toHaveText("1 / 24");
  await answerOne(page);
  const s = (await session(page))!;
  expect(s.unit).toBeNull();
  expect(new Set(s.questions.filter((q) => q.unit !== null).map((q) => q.unit)).size).toBeGreaterThan(3);
});

test("a double tap answers once and skips nothing", async ({ page }) => {
  await seed(page, { unit: 1, completed: [] }, []);
  await open(page, "en");
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  await expect(action(page)).toBeEnabled();
  await action(page).dblclick();
  await expect(count(page)).toHaveText("2 / 24");
  expect((await session(page))!.answered).toBe(1);
});

test("without a microphone the sentences can be finished, and nothing counts as said", async ({ page }) => {
  await seed(page, { unit: 1, completed: [] }, []);
  await speech(page, "none");
  await open(page, "en");
  for (let i = 0; i < 21; i++) await answerOne(page);
  for (let i = 0; i < 3; i++) {
    await expect(page.locator("[data-sentence-step=listen]")).toBeVisible();
    await action(page).click();
    await expect(page.getByText(M.en.Today.sayAlone)).toBeVisible();
    await action(page).click();
  }
  await expect(page.locator("[data-today-done]")).toBeVisible();
  expect((await state(page, "speak"))?.speakPassed ?? []).toEqual([]);
});
