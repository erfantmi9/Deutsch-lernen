import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { VERBS_NAV } from "./helpers";

const PERSONS = ["ich", "du", "er_sie_es", "wir", "ihr", "sie_Sie"] as const;
type Person = (typeof PERSONS)[number];
interface Verb {
  id: string;
  infinitive: string;
  present: Record<Person, string>;
  perfekt: { auxiliary: "haben" | "sein"; partizip2: string };
  perfektExample?: { de: string; en: string; fa: string };
}
const VERBS: Verb[] = JSON.parse(readFileSync("data/verbs/a1.json", "utf8"));
const verb = (id: string) => VERBS.find((v) => v.id === id)!;
const perfektForms = (v: Verb) =>
  Object.fromEntries(PERSONS.map((p) => [p, `${verb(v.perfekt.auxiliary).present[p]} ${v.perfekt.partizip2}`])) as Record<Person, string>;
const AUX = /(?<!\p{L})(habe|hast|hat|haben|habt|bin|bist|ist|sind|seid)(?!\p{L})/iu;
const squash = (s: string) => s.replace(/\s+/gu, " ").trim();
// Pack "pf-sein" in pack order (lib/verbPacks.ts).
const PF_SEIN = ["gehen", "fahren", "kommen", "fliegen", "laufen", "bleiben", "sein", "werden"];

/** The Perfekt sentence on screen: its two gaps hold screen-reader-only "___". Returns the verb and both answers. */
async function sentenceOnScreen(page: Page) {
  const shown = squash((await page.locator("[data-drill-sentence]").innerText()).replaceAll("___", ""));
  for (const v of VERBS) {
    const de = v.perfektExample?.de;
    if (!de) continue;
    const aux = de.match(AUX)![0];
    if (squash(de.replace(AUX, "").replace(v.perfekt.partizip2, "")) === shown) return { v, answer: `${aux} ${v.perfekt.partizip2}` };
  }
  throw new Error(`no verb for "${shown}"`);
}

for (const locale of ["en", "fa"] as const) {
  test(`a Perfekt pack: the page opens on the Perfekt, the table asks helper + participle (${locale})`, async ({ page }) => {
    await page.goto(`/${locale}/verbs/packs/pf-sein`);
    await expect(page.locator("main [role=tab][aria-selected=true]")).toHaveText(locale === "fa" ? "ماضی نقلی" : "Perfect");
    await expect(page.locator("[data-verb-example=perfekt]")).toContainText("gegangen");

    await page.locator("[data-pack-table]").click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/verbs/packs/pf-sein/table$`), VERBS_NAV);
    await expect(page.locator("[data-table-counter]")).toHaveText(`1 / ${PF_SEIN.length}`);
    await expect(page.locator("[data-table-verb]")).toHaveText("gehen");
    const forms = perfektForms(verb("gehen"));
    for (const p of PERSONS) await page.locator(`#table-${p}`).fill(p === "du" ? "hast gegangen" : forms[p]);
    await page.locator("[data-action-button]").click();
    for (const p of PERSONS) {
      await expect(page.locator(`[data-cell=${p}]`)).toHaveAttribute("data-result", p === "du" ? "wrong" : "correct");
    }
    await expect(page.locator("[data-cell=du] [data-expected]")).toContainText("bist gegangen");
  });
}

test("Perfekt pack practice: only Perfekt questions, no mode switch; all right completes the pack", async ({ page }) => {
  await page.goto("/en/verbs/practice?pack=pf-irregular");
  const action = page.locator("[data-action-button]");
  let sentences = 0;
  for (let i = 0; i < 15; i++) {
    await expect(page.locator("#verb-answer")).toBeVisible();
    await expect(page.locator("main [role=radiogroup]:not([data-aux-choice])")).toHaveCount(0);
    if (await page.locator("[data-drill-sentence]").isVisible()) {
      sentences++;
      const { answer } = await sentenceOnScreen(page);
      await page.locator("#verb-answer").fill(answer);
    } else {
      const prompt = await page.locator("main .card-hero p.text-3xl").innerText();
      const v = VERBS.find((x) => x.infinitive === prompt.split("·")[1].trim())!;
      await page.locator("[data-aux-choice] [role=radio]").filter({ hasText: v.perfekt.auxiliary }).click();
      await page.locator("#verb-answer").fill(v.perfekt.partizip2);
    }
    await action.click();
    await expect(page.locator("main [role=status]").filter({ hasText: "✓" })).toBeVisible();
    await action.click();
  }
  await expect(page.locator("[data-pack-result=passed]")).toBeVisible();
  expect(sentences).toBeGreaterThan(0); // half the questions on average; none in 15 is a 1 in 32768 chance
});

test("Perfekt sentence: both gaps fill in; a wrong helper form is pointed out", async ({ page }) => {
  await page.goto("/en/verbs/practice?pack=pf-separable");
  const action = page.locator("[data-action-button]");
  for (let i = 0; i < 14 && !(await page.locator("[data-drill-sentence]").isVisible()); i++) {
    await page.locator("[data-aux-choice] [role=radio]").first().click();
    await page.locator("#verb-answer").fill("x");
    await action.click();
    await action.click();
  }
  const { v, answer } = await sentenceOnScreen(page);
  const [aux, participle] = answer.split(" ");
  await page.locator("#verb-answer").fill(`${aux === "ist" ? "hat" : "ist"} ${participle}`);
  await action.click();
  await expect(page.locator("[data-drill-gap]").first()).toHaveText(aux);
  await expect(page.locator("[data-drill-gap]").last()).toHaveText(participle);
  await expect(page.locator("[data-drill-gap]").first()).toHaveClass(/text-danger/); // only the helper was wrong
  await expect(page.locator("[data-drill-gap]").last()).toHaveClass(/text-success/);
  const feedback = page.locator("main [role=status]").filter({ hasText: "✗" });
  await expect(feedback).toContainText(v.perfektExample!.de);
  await expect(feedback.locator(".feedback-hint")).toContainText(aux);
});

test("the verb page shows the Perfekt sentence on the Perfekt tab", async ({ page }) => {
  await page.goto("/en/verbs/essen");
  await expect(page.locator("[data-verb-example=present]")).toBeVisible();
  await page.locator("main [role=tab]").filter({ hasText: "Perfect" }).click();
  await expect(page.locator("[data-verb-example=perfekt]")).toContainText(verb("essen").perfektExample!.de);
});
