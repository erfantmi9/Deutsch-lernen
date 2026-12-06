import { describe, expect, it } from "vitest";
import {
  applyResult,
  checkAnswer,
  checkPerfekt,
  checkSentenceBlank,
  checkPerfektBlanks,
  checkPerfektSentence,
  perfektBlanks,
  REVIEW_CLEAR,
  reviewRoundLength,
  SESSION_LENGTH,
  pickQuestion,
  sentenceBlank,
  presentAnswers,
  stripUmlauts,
} from "../lib/verbDrill";
import { filterVerbs, getChangedPersons, getVerb, getVerbsByType, parseVerbUsage, perfektForms, sortByUsage, verbs } from "../lib/verbs";
import { VERB_USAGES } from "../types/verb";

const fahren = getVerb("fahren")!;
const aufstehen = getVerb("aufstehen")!;

describe("checkAnswer", () => {
  it("is case-insensitive and trims", () => {
    expect(checkAnswer("  FÄHRST ", "fährst")).toBe("correct");
  });
  it("checks umlauts strictly and flags umlaut-only mistakes", () => {
    expect(checkAnswer("fahrst", "fährst")).toBe("umlaut");
    expect(checkAnswer("faehrst", "fährst")).toBe("wrong");
  });
  it("checks ß strictly and flags it", () => {
    expect(checkAnswer("heisst", "heißt")).toBe("umlaut");
    expect(checkAnswer("heißt", "heißt")).toBe("correct");
  });
  it("returns wrong for a different word and for empty input", () => {
    expect(checkAnswer("fährt", "fährst")).toBe("wrong");
    expect(checkAnswer("", "fährst")).toBe("wrong");
  });
  it("accepts any of several answers", () => {
    expect(checkAnswer("stehe", ["stehe auf", "stehe"])).toBe("correct");
  });
  it("stripUmlauts maps ä ö ü ß", () => {
    expect(stripUmlauts("müßt äö")).toBe("musst ao");
  });
});

describe("presentAnswers / checkPerfekt", () => {
  it("separable verbs accept the form with or without prefix, and display the full split form", () => {
    const r = presentAnswers(aufstehen, "ich");
    expect(r.display).toBe("stehe auf");
    expect(r.accepted).toEqual(["stehe auf", "stehe"]);
  });
  it("needs the right auxiliary and a correct participle", () => {
    expect(checkPerfekt("sein", "gefahren", fahren).correct).toBe(true);
    expect(checkPerfekt("haben", "gefahren", fahren)).toMatchObject({ auxCorrect: false, correct: false });
    expect(checkPerfekt("sein", "gefahrn", fahren).correct).toBe(false);
    expect(checkPerfekt(null, "gefahren", fahren).correct).toBe(false);
  });
});

describe("pickQuestion", () => {
  it("never repeats the same verb twice in a row", () => {
    for (let i = 0; i < 200; i++) {
      expect(pickQuestion(verbs, "mixed", [], "gehen").verb.id).not.toBe("gehen");
    }
  });
  it("picks wrong verbs more often", () => {
    let hits = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) if (pickQuestion(verbs, "present", ["sein"], null).verb.id === "sein") hits++;
    // weight 4 of 4 + (N-1) others = 4/(N+3) vs 1/N unweighted (N=63: ≈6.1% vs ≈1.6%), so well above 2.5/N.
    expect(hits / n).toBeGreaterThan(2.5 / verbs.length);
  });
  it("respects the mode", () => {
    expect(pickQuestion(verbs, "perfekt", [], null).kind).toBe("perfekt");
    expect(pickQuestion(verbs, "present", [], null).kind).toBe("present");
  });
  it("works with a single-verb pool", () => {
    expect(pickQuestion([fahren], "present", [], "fahren").verb.id).toBe("fahren");
  });
});

describe("applyResult", () => {
  const base = { score: 0, streak: 0, bestStreak: 0, wrongVerbIds: [] as string[], reviewHits: {} as Record<string, number> };
  it("tracks score, streak, best streak and wrong ids", () => {
    const a = applyResult(base, "gehen", true);
    expect(a).toMatchObject({ score: 1, streak: 1, bestStreak: 1 });
    const b = applyResult(a, "sein", false);
    expect(b).toMatchObject({ score: 1, streak: 0, bestStreak: 1, wrongVerbIds: ["sein"] });
    expect(applyResult(b, "sein", true).wrongVerbIds).toEqual(["sein"]); // stays until REVIEW_CLEAR right in a row
  });
});

describe("verb helpers", () => {
  it("getChangedPersons finds the stem-changing forms", () => {
    expect(getChangedPersons(fahren)).toEqual(["du", "er_sie_es"]);
    expect(getChangedPersons(getVerb("essen")!)).toEqual(["du", "er_sie_es"]);
    expect(getChangedPersons(getVerb("koennen")!)).toEqual(["ich", "du", "er_sie_es"]);
    expect(getChangedPersons(getVerb("machen")!)).toEqual([]);
  });
  it("perfektForms builds auxiliary + participle", () => {
    expect(perfektForms(fahren).er_sie_es).toBe("ist gefahren");
    expect(perfektForms(getVerb("machen")!).ich).toBe("habe gemacht");
  });
  it("getters and filters", () => {
    expect(getVerbsByType("modal").map((v) => v.id)).toEqual(["koennen", "muessen", "wollen", "duerfen", "moegen", "sollen"]);
    expect(filterVerbs({ type: "separable", level: "A1" }).map((v) => v.id)).toEqual([
      "aufstehen", "anrufen", "einkaufen", "ankommen", "einladen", "mitkommen", "anfangen", "aufmachen",
      "zumachen", "fernsehen", "abholen", "aussteigen", "einsteigen", "umsteigen", "mitbringen", "abfahren", "anmachen",
      "ausmachen", "anmelden", "ansehen", "anziehen", "ausziehen", "ausfuellen", "aussehen", "ausgehen", "aufraeumen",
      "aufwachen", "einschlafen", "kennenlernen", "mitnehmen", "zuhoeren", "zurueckkommen", "umziehen", "ankreuzen", "aufhoeren",
    ]);
    expect(filterVerbs({ type: "reflexive" }).map((v) => v.id)).toEqual(["freuen", "interessieren", "setzen", "beeilen", "vorstellen", "entschuldigen"]);
    expect(filterVerbs({ type: "modal", category: "movement" })).toEqual([]);
    expect(getVerb("nope")).toBeUndefined();
  });
  it("ranks every verb by usage, essentials first", () => {
    const essential = filterVerbs({ usage: "essential" });
    expect(essential.length).toBeGreaterThanOrEqual(35);
    expect(essential.length).toBeLessThanOrEqual(45);
    for (const id of ["sein", "haben", "gehen", "koennen", "machen"]) expect(getVerb(id)!.usage).toBe("essential");
    const sorted = sortByUsage(verbs).map((v) => VERB_USAGES.indexOf(v.usage));
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
    expect(sortByUsage(verbs)).toHaveLength(verbs.length);
    expect(parseVerbUsage("common")).toBe("common");
    expect(parseVerbUsage("nope")).toBeNull();
    expect(parseVerbUsage(null)).toBeNull();
  });
});

describe("fill-in-the-blank sentence", () => {
  it("every example blank is fair: once in the sentence, a present-tense finite form, the prefix after it", () => {
    const problems = verbs.map((v) => [v.id, checkSentenceBlank(v)]).filter(([, p]) => p !== null);
    expect(problems).toEqual([]);
    expect(verbs.filter((v) => v.example.blank).length).toBeGreaterThan(150);
  });
  it("leaves out only the stem of a separable verb; the prefix stays in the sentence", () => {
    expect(sentenceBlank(aufstehen)).toEqual({ before: "Ich ", after: " um sieben Uhr auf.", answer: "stehe" });
  });
  it("keeps the reflexive pronoun and matches a capitalised first word", () => {
    expect(sentenceBlank(getVerb("freuen")!)?.after).toMatch(/^ mich /u);
    expect(sentenceBlank(getVerb("mitkommen")!)).toMatchObject({ before: "", answer: "Kommst" });
    expect(checkAnswer("kommst", sentenceBlank(getVerb("mitkommen")!)!.answer)).toBe("correct");
  });
  it("flags unfair blanks", () => {
    const withBlank = (blank: string) => ({ ...aufstehen, example: { ...aufstehen.example, blank } });
    expect(checkSentenceBlank(withBlank("steh"))).toMatch(/0 times/u);
    expect(checkSentenceBlank(withBlank("Uhr"))).toMatch(/not a present-tense form/u);
    expect(checkSentenceBlank({ ...fahren, example: { ...fahren.example, blank: "Bus" } })).not.toBeNull();
  });
  it("asks sentences only when asked to, matching the mode, and only for verbs that have one", () => {
    const vorstellen = getVerb("vorstellen")!;
    const kinds = (mode: "present" | "perfekt" | "mixed", pool = verbs) =>
      new Set(Array.from({ length: 300 }, () => pickQuestion(pool, mode, [], null, Math.random, { sentences: true }).kind));
    expect(kinds("present")).toEqual(new Set(["present", "sentence"]));
    expect(kinds("mixed")).toEqual(new Set(["present", "perfekt", "sentence", "perfektSentence"]));
    expect(kinds("perfekt")).toEqual(new Set(["perfekt", "perfektSentence"]));
    expect(kinds("present", [vorstellen])).toEqual(new Set(["present"]));
    expect(kinds("perfekt", [getVerb("koennen")!])).toEqual(new Set(["perfekt"])); // modals: no Perfekt sentence
    for (let i = 0; i < 100; i++) expect(pickQuestion(verbs, "mixed", [], null).kind).not.toBe("sentence");
  });
});

describe("review list", () => {
  const base = { score: 0, streak: 0, bestStreak: 0, wrongVerbIds: [] as string[], reviewHits: {} as Record<string, number> };
  const run = (answers: [string, boolean][]) => answers.reduce((s, [id, ok]) => applyResult(s, id, ok), base);
  it(`takes a verb off after ${REVIEW_CLEAR} right answers in a row`, () => {
    const s = run([["sein", false], ["sein", true], ["sein", true]]);
    expect(s.wrongVerbIds).toEqual(["sein"]);
    expect(s.reviewHits).toEqual({ sein: 2 });
    const cleared = applyResult(s, "sein", true);
    expect(cleared.wrongVerbIds).toEqual([]);
    expect(cleared.reviewHits).toEqual({});
  });
  it("a wrong answer starts the count again", () => {
    const s = run([["sein", false], ["sein", true], ["sein", true], ["sein", false], ["sein", true]]);
    expect(s.wrongVerbIds).toEqual(["sein"]);
    expect(s.reviewHits).toEqual({ sein: 1 });
  });
  it("right answers for verbs not on the list change nothing; other verbs keep their count", () => {
    const s = run([["sein", false], ["haben", false], ["haben", true], ["gehen", true]]);
    expect(s.wrongVerbIds).toEqual(["sein", "haben"]);
    expect(s.reviewHits).toEqual({ sein: 0, haben: 1 });
  });
  it("a review round asks three questions per verb, between 5 and SESSION_LENGTH", () => {
    expect(reviewRoundLength(1)).toBe(5);
    expect(reviewRoundLength(3)).toBe(9);
    expect(reviewRoundLength(40)).toBe(SESSION_LENGTH);
  });
});

describe("Perfekt sentence", () => {
  it("every Perfekt sentence is fair; all verbs but the modals have one", () => {
    expect(verbs.map((v) => [v.id, checkPerfektBlanks(v)]).filter(([, p]) => p !== null)).toEqual([]);
    expect(verbs.filter((v) => !v.perfektExample).map((v) => v.id).sort()).toEqual(
      ["duerfen", "koennen", "moegen", "muessen", "sollen", "wollen"],
    );
  });
  it("leaves out the helper and the participle (a separable participle is one word)", () => {
    expect(perfektBlanks(aufstehen)).toEqual({
      before: "Heute ",
      between: " ich um sechs Uhr ",
      after: ".",
      aux: "bin",
      participle: "aufgestanden",
    });
    expect(perfektBlanks(getVerb("machen")!)).toMatchObject({ before: "Was ", aux: "hast", participle: "gemacht" });
  });
  it("checks both words typed in one field, the helper first", () => {
    const b = perfektBlanks(aufstehen)!;
    expect(checkPerfektSentence(" Bin  aufgestanden ", b)).toEqual({ auxCorrect: true, participle: "correct", correct: true });
    expect(checkPerfektSentence("habe aufgestanden", b)).toMatchObject({ auxCorrect: false, correct: false });
    expect(checkPerfektSentence("bin aufgestanen", b)).toMatchObject({ auxCorrect: true, participle: "wrong" });
    expect(checkPerfektSentence("aufgestanden", b).correct).toBe(false);
    const r = perfektBlanks(getVerb("aufraeumen")!)!;
    expect(checkPerfektSentence(`${r.aux} aufgeraumt`, r).participle).toBe("umlaut");
  });
  it("flags unfair sentences", () => {
    const withDe = (de: string) => ({ ...fahren, perfektExample: { de, en: "", fa: "" } });
    expect(checkPerfektBlanks(withDe("Ich habe gefahren."))).toMatch(/sein/u);
    expect(checkPerfektBlanks(withDe("Ich bin gefahren und bin müde."))).toMatch(/exactly one/u);
    expect(checkPerfektBlanks(withDe("Gefahren bin ich."))).toMatch(/before/u);
  });
});
