import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { gotoVerbs, VERBS_NAV } from "./helpers";

type Person = "ich" | "du" | "er_sie_es" | "wir" | "ihr" | "sie_Sie";
const VERBS: { id: string; present: Record<Person, string>; example: { blank?: string } }[] = JSON.parse(
  readFileSync("data/verbs/a1.json", "utf8"),
);
const sein = VERBS.find((v) => v.id === "sein")!;
const PRONOUN_PERSON: Record<string, Person> = {
  ich: "ich",
  du: "du",
  "er/sie/es": "er_sie_es",
  wir: "wir",
  ihr: "ihr",
  "sie/Sie": "sie_Sie",
};

/** The review list holds these verbs; present mode (a form or a sentence, no Perfekt). Seeded on the first page only. */
async function withReviewList(page: Page, wrongVerbIds: string[]) {
  await page.addInitScript((ids) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "deutsch-learner:verbs",
      JSON.stringify({ state: { score: 0, streak: 0, bestStreak: 0, wrongVerbIds: ids, reviewHits: {}, mode: "present", completedPacks: [] }, version: 1 }),
    );
  }, wrongVerbIds);
}

/** The right answer to the question on screen, for "sein". */
async function seinAnswer(page: Page) {
  if (await page.locator("[data-drill-sentence]").isVisible()) return sein.example.blank!;
  const pronoun = (await page.locator("main .card-hero p.text-3xl .text-primary").innerText()).trim();
  return sein.present[PRONOUN_PERSON[pronoun]];
}

async function answer(page: Page, right: boolean) {
  await page.locator("#verb-answer").fill(right ? await seinAnswer(page) : "falsch");
  await page.locator("[data-action-button]").click();
}

test.describe("verb review", () => {
  test("no card while the list is empty; the review page says there is nothing to review", async ({ page }) => {
    await gotoVerbs(page, "/en/verbs");
    await expect(page.locator("[data-verb-review]")).toHaveCount(0);
    await page.goto("/en/verbs/practice?review=1");
    await expect(page.locator("[data-review-empty]")).toBeVisible();
    await expect(page.locator("[data-review-empty] a[href$='/en/verbs/packs']")).toBeVisible();
  });

  for (const locale of ["en", "fa"] as const) {
    test(`the card shows the count on the verbs page and the packs list, and opens the review (${locale})`, async ({ page }) => {
      await withReviewList(page, ["sein", "haben", "gehen"]);
      await page.goto(`/${locale}/verbs/packs`);
      await expect(page.locator("[data-verb-review]")).toContainText(locale === "fa" ? "۳" : "3");
      await gotoVerbs(page, `/${locale}/verbs`);
      const card = page.locator("[data-verb-review]");
      await expect(card).toContainText(locale === "fa" ? "۳" : "3");
      await card.locator("[data-review-start]").click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/verbs/practice\\?review=1$`), VERBS_NAV);
      await expect(page.locator("[data-round-counter]")).toHaveText("1 / 9"); // three questions per verb
    });
  }

  test("three right in a row take a verb off the list; a wrong answer starts the count again", async ({ page }) => {
    await withReviewList(page, ["sein"]);
    await page.goto("/en/verbs/practice?review=1");
    const action = page.locator("[data-action-button]");
    await expect(page.locator("[data-round-counter]")).toHaveText("1 / 5");

    await answer(page, true);
    await expect(page.locator("[data-review-hits]")).toHaveAttribute("data-review-hits", "1");
    await action.click();
    await answer(page, false);
    await expect(page.locator("[data-review-hits]")).toHaveAttribute("data-review-hits", "0");
    await action.click();
    await answer(page, true);
    await action.click();
    await answer(page, true);
    await expect(page.locator("[data-review-hits]")).toHaveAttribute("data-review-hits", "2");
    await action.click();
    await answer(page, true);
    await expect(page.locator("[data-review-cleared]")).toBeVisible();
    await action.click();

    const result = page.locator("[data-review-result]");
    await expect(result).toBeVisible();
    await expect(result).toContainText("1 off the list");
    await expect(result.locator("[data-review-rest]")).toHaveCount(0);

    await gotoVerbs(page, "/en/verbs");
    await expect(page.locator("[data-verb-review]")).toHaveCount(0);
  });

  test("review the rest: a new round over the verbs still on the list", async ({ page }) => {
    await withReviewList(page, ["sein"]);
    await page.goto("/en/verbs/practice?review=1");
    const action = page.locator("[data-action-button]");
    for (let i = 0; i < 5; i++) {
      await answer(page, false);
      await action.click();
    }
    const rest = page.locator("[data-review-rest]");
    await expect(rest).toContainText("1");
    await rest.click();
    await expect(page.locator("[data-round-counter]")).toHaveText("1 / 5");
    await expect(page.locator("#verb-answer")).toBeFocused();
  });
});
