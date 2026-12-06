import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { VERBS_NAV } from "./helpers";

const PERSONS = ["ich", "du", "er_sie_es", "wir", "ihr", "sie_Sie"] as const;
type Person = (typeof PERSONS)[number];
const VERBS: { id: string; present: Record<Person, string> }[] = JSON.parse(readFileSync("data/verbs/a1.json", "utf8"));
const present = (id: string) => VERBS.find((v) => v.id === id)!.present;
// Pack "core" in pack order (lib/verbPacks.ts): sein, haben, werden, wissen. None is separable.
const CORE = ["sein", "haben", "werden", "wissen"];

const field = (page: Page, p: Person) => page.locator(`#table-${p}`);

async function fillAll(page: Page, forms: Record<Person, string>) {
  for (const p of PERSONS) await field(page, p).fill(forms[p]);
}

for (const locale of ["en", "fa"] as const) {
  test.describe(`verb pack table (${locale})`, () => {
    test("step 1 on the pack page opens the table in focus mode; each cell is checked on its own", async ({ page }) => {
      await page.goto(`/${locale}/verbs/packs/core`);
      await page.locator("[data-pack-table]").click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/verbs/packs/core/table$`), VERBS_NAV);
      await expect(page.locator("header.app-header")).toBeHidden();
      await expect(page.locator("nav.app-bottom-nav")).toBeHidden();
      await expect(page.locator("[data-table-counter]")).toHaveText("1 / 4");
      await expect(page.locator("[data-table-verb]")).toHaveText("sein");
      await expect(field(page, "ich")).toBeFocused();

      // Check stays disabled, and says how many forms are missing, until all six are filled.
      const action = page.locator("[data-action-button]");
      await field(page, "ich").fill("bin");
      await expect(action).toHaveAttribute("aria-disabled", "true");
      await expect(action.locator("xpath=preceding-sibling::p")).toContainText(locale === "fa" ? "۵" : "5");

      await fillAll(page, { ...present("sein"), ihr: "seit" });
      await action.click();
      for (const p of PERSONS) {
        await expect(page.locator(`[data-cell=${p}]`)).toHaveAttribute("data-result", p === "ihr" ? "wrong" : "correct");
      }
      await expect(page.locator("[data-cell=ihr] [data-expected]")).toContainText("seid");
      await expect(page.locator("[data-expected]")).toHaveCount(1);
      await expect(field(page, "ihr")).toHaveAttribute("aria-invalid", "true");
      const feedback = page.locator("main [role=status].min-h-feedback-sm");
      await expect(feedback).toContainText(locale === "fa" ? "۵" : "5");
      await expect(feedback).toBeInViewport();
      await expect(action).toBeFocused();
      await expect(field(page, "ich")).toHaveAttribute("readonly", "");

      await action.click(); // next verb
      await expect(page.locator("[data-table-counter]")).toHaveText("2 / 4");
      await expect(page.locator("[data-table-verb]")).toHaveText("haben");
      await expect(field(page, "ich")).toBeFocused();
      await expect(field(page, "ich")).toHaveValue("");
    });

    test("whole pack: summary with the score and the way to the 15-question practice", async ({ page }) => {
      await page.goto(`/${locale}/verbs/packs/core/table`);
      const action = page.locator("[data-action-button]");
      for (const [i, id] of CORE.entries()) {
        await expect(page.locator("[data-table-verb]")).toHaveText(id);
        await fillAll(page, i === 1 ? { ...present(id), du: "habst" } : present(id)); // one mistake in haben
        await action.click();
        await action.click();
      }
      const summary = page.locator("[data-table-summary]");
      await expect(summary).toBeVisible();
      await expect(summary.locator("h2")).toBeFocused();
      await expect(summary).toContainText(locale === "fa" ? "۲۳" : "23"); // 23 of 24
      await expect(summary.locator("ul a")).toHaveCount(1);
      await expect(summary.locator("ul a")).toHaveAttribute("href", new RegExp(`/${locale}/verbs/haben$`));

      await summary.locator("[data-table-to-practice]").click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/verbs/practice\\?pack=core$`));
      await expect(page.locator("#verb-answer")).toBeVisible();
    });
  });
}

test("umlauts: ä ö ü ß go into the field last focused; a missing umlaut is flagged, not just wrong", async ({ page }) => {
  await page.goto("/en/verbs/packs/a-ae/table"); // fahren first
  await expect(page.locator("[data-table-verb]")).toHaveText("fahren");
  await fillAll(page, present("fahren"));

  // Retype "du" with the on-screen ä: f + ä + hrst.
  await field(page, "du").fill("f");
  await page.getByRole("button", { name: "Insert ä" }).click();
  await expect(field(page, "du")).toBeFocused();
  await field(page, "du").press("End");
  await field(page, "du").pressSequentially("hrst");
  await expect(field(page, "du")).toHaveValue("fährst");

  await field(page, "er_sie_es").fill("fahrt"); // umlaut missing
  await page.locator("[data-action-button]").click();
  await expect(page.locator("[data-cell=du]")).toHaveAttribute("data-result", "correct");
  await expect(page.locator("[data-cell=er_sie_es]")).toHaveAttribute("data-result", "umlaut");
  await expect(page.locator("[data-cell=er_sie_es] [data-expected]")).toContainText("fährt");
  await expect(page.locator("main [role=status] .feedback-hint")).toBeVisible();
});

test("Enter moves to the next empty field, then checks", async ({ page }) => {
  await page.goto("/en/verbs/packs/core/table");
  const forms = present("sein");
  for (const [i, p] of PERSONS.entries()) {
    await expect(field(page, p)).toBeFocused();
    await field(page, p).pressSequentially(forms[p]);
    await field(page, p).press("Enter");
    if (i < PERSONS.length - 1) await expect(field(page, PERSONS[i + 1])).toBeFocused();
  }
  await expect(page.locator("[data-cell=ich]")).toHaveAttribute("data-result", "correct");
  await expect(page.locator("[data-action-button]")).toBeFocused();
});
