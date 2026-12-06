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

async function startRolePlay(page: Page, locale: "en" | "fa", level: "choose" | "build" | "speak") {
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

// Speech recognition: headless Chromium cannot recognise speech, so it is replaced by a fake that "hears" whatever the
// test put in window.__say (null: nothing heard, "!<error>": that recognition error). As in speak.spec.ts.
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
      private timer: ReturnType<typeof setTimeout> | null = null;
      start() {
        this.timer = setTimeout(() => {
          const text = w.__say as string | null;
          if (typeof text === "string" && text.startsWith("!")) this.onerror?.({ error: text.slice(1) });
          else if (text) this.onresult?.({ results: [Object.assign([{ transcript: text }], { isFinal: true })] });
          else this.onerror?.({ error: "no-speech" });
          this.onend?.();
        }, 50);
      }
      stop() {}
      abort() {
        if (this.timer) clearTimeout(this.timer);
      }
    }
    w.SpeechRecognition = w.webkitSpeechRecognition = FakeRecognition;
  });
}
const say = (page: Page, text: string | null) => page.evaluate((t) => ((window as unknown as { __say: string | null }).__say = t), text);

test("say it: the line is checked word by word; again until understood, or skip", async ({ page }) => {
  test.setTimeout(60_000);
  const m = M.en.Dialogues.roleplay;
  await fakeRecognition(page);
  await startRolePlay(page, "en", "speak");
  await expect(page.locator("[data-rp-say]")).toContainText(MINE[0].en);
  await expect(status(page)).toHaveText(m.speakTurn);
  await expect(action(page)).toBeFocused();
  await expect(page.locator("[data-rp-line]")).toHaveCount(0);
  await page.locator("[data-rp-show-line]").click();
  await expect(page.locator("[data-rp-line]")).toHaveText(MINE[0].de);

  // Nothing heard, then only the first word: not yet, the missing words marked, skip offered.
  await say(page, null);
  await action(page).click();
  await expect(status(page)).toHaveText(M.en.Speak.heardNothing);
  await say(page, MINE[0].de.split(/\s+/u)[0]);
  await action(page).click();
  await expect(status(page)).toHaveText(m.notYet);
  await expect(page.locator("[data-speak-diff] [data-mark=missing]").first()).toBeVisible();
  await expect(page.locator("[data-rp-skip]")).toBeVisible();
  await expect(action(page)).toContainText(m.speakAgain);

  // The whole line: understood, it joins the chat.
  await say(page, MINE[0].de);
  await action(page).click();
  await expect(status(page)).toContainText(m.correct);
  await expect(page.locator("[data-line]").last()).toContainText(MINE[0].de);
  await action(page).click();

  // The second line is skipped (wrong), the rest said right.
  for (const [i, line] of MINE.slice(1).entries()) {
    if (i === 0) {
      await say(page, "ganz anders");
      await action(page).click();
      await page.locator("[data-rp-skip]").click();
      await expect(status(page)).toContainText(`${m.wrong} ${line.de}`);
    } else {
      await say(page, line.de);
      await action(page).click();
      await expect(status(page)).toContainText(m.correct);
    }
    await action(page).click();
  }
  await expect(page.getByRole("heading", { name: m.done })).toBeFocused();
  await expect(status(page)).toContainText(`${MINE.length - 1} of ${MINE.length}`);
});

test("say it: a blocked microphone is explained", async ({ page }) => {
  await fakeRecognition(page);
  await startRolePlay(page, "en", "speak");
  await say(page, "!not-allowed");
  await action(page).click();
  await expect(status(page)).toHaveText(M.en.Speak.problems.blocked);
});

test("without speech recognition (Firefox) there is no 'say it' level", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    delete w.SpeechRecognition;
    delete w.webkitSpeechRecognition;
  });
  await page.goto(`/en/dialogues/${D.id}`);
  const m = M.en.Dialogues;
  await page.getByRole("group", { name: m.modeLabel }).getByRole("button", { name: m.modes.roleplay, exact: true }).click();
  await expect(page.locator("[data-rp-level=build]")).toBeVisible();
  await expect(page.locator("[data-rp-level=speak]")).toHaveCount(0);
});
