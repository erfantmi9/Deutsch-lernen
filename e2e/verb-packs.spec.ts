import { expect, test } from "@playwright/test";
import { gotoVerbs, VERBS_NAV } from "./helpers";

for (const locale of ["en", "fa"] as const) {
  test.describe(`verb packs (${locale})`, () => {
    test("the list suggests pack 1; its page teaches the pattern and opens the pack's practice", async ({ page }) => {
      await gotoVerbs(page, `/${locale}/verbs`);
      const card = page.locator("[data-pack-next]");
      await expect(card).toBeVisible();
      await card.locator("[data-pack-start]").click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/verbs/packs/core$`), VERBS_NAV);
      await expect(page.locator("main h1")).toHaveCount(1);
      await expect(page.locator("main h1")).toBeVisible();
      await expect(page.locator("[data-pack-focus]")).toContainText("ich bin");
      await expect(page.locator("main [role=tablist]").first()).toBeVisible(); // model table (sein)
      await expect(page.locator("main ul li a[href*='/verbs/']")).toHaveCount(4);

      await page.locator("[data-pack-practice]").click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/verbs/practice\\?pack=core$`));
      await expect(page.locator("#verb-answer")).toBeVisible();
      await expect(page.locator("#drill-title")).not.toHaveText("");

      await page.locator("main a[aria-label]").first().click(); // ✕ back to the pack
      await expect(page).toHaveURL(new RegExp(`/${locale}/verbs/packs/core$`));
    });

    test("a round below the pass mark does not complete the pack", async ({ page }) => {
      await page.goto(`/${locale}/verbs/practice?pack=core`);
      const action = page.locator("[data-action-button]");
      for (let i = 0; i < 15; i++) {
        await page.locator("#verb-answer").fill("x");
        const aux = page.locator("[data-aux-choice] [role=radio]");
        if ((await aux.count()) > 0) await aux.first().click();
        await action.click();
        await action.click();
      }
      await expect(page.locator("[data-pack-result=failed]")).toBeVisible();
      await page.goto(`/${locale}/verbs/packs/core`);
      await expect(page.locator("[data-pack-done]")).toHaveCount(0);
    });

    test("completed packs are ticked and the next one is suggested", async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem(
          "deutsch-learner:verbs",
          JSON.stringify({ state: { score: 0, streak: 0, bestStreak: 0, wrongVerbIds: [], mode: "present", completedPacks: ["core"] }, version: 1 }),
        );
      });
      await page.goto(`/${locale}/verbs/packs`);
      await expect(page.locator("[data-pack=core][data-done]")).toBeVisible();
      await expect(page.locator("[data-packs-progress]")).toContainText(locale === "fa" ? "۱" : "1");
      await gotoVerbs(page, `/${locale}/verbs`);
      await expect(page.locator("[data-pack-start]")).toHaveAttribute("href", new RegExp(`/${locale}/verbs/packs/regular-1$`));
      await page.goto(`/${locale}/verbs/packs/core`);
      await expect(page.locator("[data-pack-done]")).toBeVisible();
    });
  });
}
