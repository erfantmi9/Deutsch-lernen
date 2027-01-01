import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { shot } from "./helpers";

// Home: today's session with one button and nothing to choose, the path of 12 units, the daily goal after the first
// answer, everything else folded, and no hydration shift.

const M = { en: JSON.parse(readFileSync("messages/en.json", "utf8")), fa: JSON.parse(readFileSync("messages/fa.json", "utf8")) };
const hero = (page: Page) => page.locator("[data-today]");
const cta = (page: Page) => page.locator("a[data-hero-cta]");

interface Course { unit: number | null; completed: number[]; finished?: Record<string, number>; session?: "started" | "done" }

/** Someone who answered something today, at the given place on the path. */
async function seed(page: Page, { session, ...course }: Course) {
  await page.addInitScript(
    ({ course, session }) => {
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      localStorage.setItem("deutsch-learner:activity", JSON.stringify({ state: { days: { [today]: 3 } }, version: 1 }));
      const questions = ["kopf", "hand"].map((id) => ({ part: "articles", kind: "article", id, unit: null }));
      const saved = session ? { date: today, unit: course.unit, questions, answered: session === "done" ? 2 : 1, ...(session === "done" ? { finished: true } : {}) } : null;
      localStorage.setItem("deutsch-learner:course", JSON.stringify({ state: { finished: {}, ...course, session: saved, extra: null }, version: 2 }));
    },
    { course, session },
  );
}

/** Nothing to choose or to set in the hero, whatever its state. */
async function expectNoPicker(page: Page) {
  await expect(hero(page).locator("select, input, button, [role=combobox], [role=listbox], [role=radio], details")).toHaveCount(0);
  await expect(hero(page).locator("a")).toHaveCount(1);
  await expect(page.locator("main select")).toHaveCount(0);
}

function homeTests(locale: "en" | "fa") {
  const { Path: p, Today: T, Units: U } = M[locale];
  const unitLine = (n: number) => new RegExp(`${n === 1 ? "[1۱]" : "[3۳]"} · ${U.names[n]}$`);

  test(`new user: today's practice of unit 1, one button, no picker, no daily goal yet`, async ({ page }, testInfo) => {
    await page.goto(`/${locale}`);
    await expect(cta(page)).toHaveAttribute("href", `/${locale}/today`);
    await expect(cta(page)).toContainText(T.home.start);
    await expect(page.locator("#today-title")).toHaveText(T.title);
    await expect(page.locator("[data-today-unit]")).toHaveText(unitLine(1));
    await expectNoPicker(page);
    await expect(page.locator("main .btn-primary:visible")).toHaveCount(1);
    await expect(page.locator("[data-goal]")).toHaveCount(0);
    await expect(page.locator("[data-unit]")).toHaveCount(12);
    await expect(page.locator("[data-unit='1']")).toHaveAttribute("data-state", "current");
    await expect(page.locator("[data-unit][data-state=open]")).toHaveCount(11);
    await shot(page, testInfo, "home", locale, "1-new");
  });

  test(`greets in German by the local time of day, with a translation`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 10, 10, 8, 30));
    await page.goto(`/${locale}`);
    const row = page.locator("[data-greeting]");
    await expect(row).toHaveAttribute("data-greeting", "morning");
    await expect(row).toContainText("Guten Morgen!");
    await expect(row).toContainText(p.greeting.morning);

    await page.clock.setFixedTime(new Date(2026, 10, 10, 23, 15));
    await page.reload();
    await expect(row).toHaveAttribute("data-greeting", "night");
    await expect(row).toContainText("Noch wach?");
  });

  test(`on the way: continue today's session; done, current and open units`, async ({ page }, testInfo) => {
    await seed(page, { unit: 3, completed: [1, 2, 5], finished: { 3: 1 }, session: "started" });
    await page.goto(`/${locale}`);
    await expect(cta(page)).toContainText(T.home.resume);
    await expect(page.locator("[data-today-unit]")).toHaveText(unitLine(3));
    await expectNoPicker(page);
    const states = await page.locator("[data-unit]").evaluateAll((els) => els.map((e) => e.getAttribute("data-state")));
    expect(states).toEqual(["done", "done", "current", "open", "done", ...Array(7).fill("open")]);
    await expect(page.locator("[data-goal]")).toBeVisible();
    await shot(page, testInfo, "home", locale, "2-started");

    // A unit opens in place, one at a time: practice, and the skip test while it is not done.
    const unit = (n: number) => page.locator(`[data-unit='${n}']`);
    await expect(page.locator("[data-unit-practise]:visible")).toHaveCount(0);
    await unit(3).locator("summary").click();
    await expect(unit(3).locator("[data-unit-practise]")).toHaveAttribute("href", `/${locale}/today?unit=3`);
    await expect(unit(3).locator("[data-unit-skip]")).toHaveAttribute("href", `/${locale}/today?unit=3&test=1`);
    await unit(3).scrollIntoViewIfNeeded();
    await shot(page, testInfo, "home", locale, "3-unit-open");
    await unit(1).locator("summary").click();
    await expect(page.locator("[data-unit-practise]:visible")).toHaveCount(1);
    await expect(unit(1).locator("[data-unit-skip]")).toHaveCount(0);
  });

  test(`after today's session: done, with a quiet way to one more round`, async ({ page }, testInfo) => {
    await seed(page, { unit: 3, completed: [1, 2], session: "done" });
    await page.goto(`/${locale}`);
    await expect(hero(page)).toHaveAttribute("data-state", "done");
    await expect(page.locator("#today-title")).toContainText(T.doneTitle);
    await expect(cta(page)).toHaveCount(0);
    await expect(page.locator("main .btn-primary:visible")).toHaveCount(0);
    await expect(page.locator("[data-one-more]")).toHaveAttribute("href", `/${locale}/today?unit=3`);
    await expectNoPicker(page);
    await shot(page, testInfo, "home", locale, "4-done");
  });

  test(`after unit 12: all units mixed`, async ({ page }) => {
    await seed(page, { unit: null, completed: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] });
    await page.goto(`/${locale}`);
    await expect(page.locator("[data-today-unit]")).toHaveText(U.allLine);
    await expect(cta(page)).toHaveAttribute("href", `/${locale}/today`);
    await expect(page.locator("[data-unit][data-state=done]")).toHaveCount(12);
  });

  test(`all other sections are folded, also without JavaScript`, async ({ page }, testInfo) => {
    await page.goto(`/${locale}`);
    const sections = page.locator("[data-home-sections]");
    await expect(sections.locator("a").first()).toBeHidden();
    await sections.locator("summary").click();
    await expect(sections.locator(`a[href='/${locale}/verbs']`)).toBeVisible();

    const ctx = await page.context().browser()!.newContext({ javaScriptEnabled: false, viewport: page.viewportSize()!, baseURL: testInfo.project.use.baseURL });
    const ssr = await ctx.newPage();
    await ssr.goto(`/${locale}`);
    await ssr.locator("[data-home-sections] summary").click();
    await expect(ssr.locator(`[data-home-sections] a[href='/${locale}/verbs']`)).toBeVisible();
    await ctx.close();
  });

  test(`no hydration shift: button, units and sections keep their place, no label swap`, async ({ page }, testInfo) => {
    await seed(page, { unit: 3, completed: [1, 2], session: "started" });
    // Server HTML (JS disabled): a skeleton, never a default label that is later replaced.
    const ctx = await page.context().browser()!.newContext({ javaScriptEnabled: false, viewport: page.viewportSize()!, baseURL: testInfo.project.use.baseURL });
    const ssr = await ctx.newPage();
    await ssr.goto(`/${locale}`);
    await expect(ssr.locator("[data-hero-cta]")).toHaveAttribute("aria-busy", "true");
    await expect(hero(ssr)).toHaveAttribute("aria-busy", "true");
    await expect(ssr.locator("[data-hero-cta]")).not.toContainText(T.home.start);
    await ctx.close();

    // Real load: sample every frame from first paint until well after hydration, relative to the top of the page.
    await page.addInitScript(() => {
      const w = window as unknown as { __samples: { busy: boolean; at: string; text: string }[] };
      w.__samples = [];
      let n = 0;
      const tick = () => {
        const button = document.querySelector("[data-hero-cta]");
        const els = [button, document.querySelector("[data-today]"), ...document.querySelectorAll("[data-unit]")];
        if (button && els.length === 14) {
          const main = document.querySelector("main")!.getBoundingClientRect().top;
          w.__samples.push({
            busy: button.getAttribute("aria-busy") === "true",
            at: els.map((el) => `${Math.round(el!.getBoundingClientRect().top - main)}+${Math.round(el!.getBoundingClientRect().height)}`).join(" "),
            text: [...button.childNodes].filter((c) => !(c instanceof HTMLElement && c.classList.contains("sr-only"))).map((c) => c.textContent).join("").trim(),
          });
        }
        if (n++ < 400) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto(`/${locale}`);
    await expect(cta(page)).toBeVisible();
    await page.waitForTimeout(1000);
    const samples = await page.evaluate(() => (window as unknown as { __samples: { busy: boolean; at: string; text: string }[] }).__samples);
    expect(samples.some((s) => s.busy)).toBe(true); // the skeleton was painted before hydration
    expect(samples.at(-1)!.busy).toBe(false);
    expect([...new Set(samples.map((s) => s.at))], "tops and heights").toHaveLength(1);
    expect([...new Set(samples.map((s) => s.text).filter(Boolean))]).toHaveLength(1);
  });

  test(`goal pills are at least 44px tall`, async ({ page }) => {
    await seed(page, { unit: 1, completed: [] });
    await page.goto(`/${locale}`);
    const pills = page.getByRole("group", { name: p.goalChoose }).getByRole("button");
    await expect(pills).toHaveCount(3);
    for (const b of await pills.all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
}

for (const locale of ["en", "fa"] as const) test.describe(`home (${locale})`, () => homeTests(locale));
