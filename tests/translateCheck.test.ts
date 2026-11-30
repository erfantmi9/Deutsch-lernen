import { describe, expect, it } from "vitest";
import { verbs } from "@/lib/verbs";
import { buildVerbForms, checkLine, nextQueue, passageResult, pickReserve, scoreOf, weakWords } from "@/lib/translateCheck";

const forms = buildVerbForms(verbs);
const kinds = (r: ReturnType<typeof checkLine>) => r.problems.map((p) => p.kind);

describe("checkLine", () => {
  it("gives 10 for an accepted translation and picks the closest one", () => {
    const r = checkLine(["Ich gehe heute ins Kino.", "Heute gehe ich ins Kino."], ["heute gehe ich ins Kino"], forms);
    expect(r.score).toBe(10);
    expect(r.passed).toBe(true);
    expect(r.closest).toBe("Heute gehe ich ins Kino.");
  });

  it("names an article mistake", () => {
    const r = checkLine(["Ich habe einen Bruder."], ["Ich habe ein Bruder."], forms);
    expect(kinds(r)).toEqual(["article"]);
    expect(r.passed).toBe(false);
    expect(r.score).toBeLessThanOrEqual(8);
  });

  it("names a verb form mistake with its verb", () => {
    const r = checkLine(["Du wohnst in Berlin."], ["Du wohne in Berlin."], forms);
    expect(r.problems).toEqual([{ kind: "verbForm", expected: "wohnst", typed: "wohne", verbId: "wohnen" }]);
  });

  it("does not take a one-letter grammar ending for a typo", () => {
    expect(kinds(checkLine(["Er wohnt in Wien."], ["Er wohne in Wien."], forms))).toEqual(["verbForm"]);
    expect(kinds(checkLine(["Ich fahre mit einem Bus."], ["Ich fahre mit einen Bus."], forms))).toEqual(["article"]);
    expect(kinds(checkLine(["Er fährt nach Graz."], ["Er fahrt nach Graz."], forms))).toEqual(["verbForm"]);
  });

  it("finds swapped words as a word order mistake", () => {
    const r = checkLine(["Heute gehe ich ins Kino."], ["Heute ich gehe ins Kino."], forms);
    expect(new Set(kinds(r))).toEqual(new Set(["order"]));
    expect(r.passed).toBe(false);
  });

  it("finds a verb at the wrong end as a word order mistake", () => {
    const r = checkLine(["Ich rufe meine Mutter an."], ["Ich rufe an meine Mutter."], forms);
    expect(kinds(r)).toContain("order");
    expect(kinds(r)).not.toContain("word");
  });

  it("tells nicht and kein apart", () => {
    const r = checkLine(["Ich habe keine Zeit."], ["Ich habe nicht Zeit."], forms);
    expect(kinds(r)).toEqual(["negation"]);
  });

  it("lets minor slips pass with 9", () => {
    const r = checkLine(["Das Zimmer ist schön."], ["Das zimmer ist schon."], forms);
    expect(new Set(kinds(r))).toEqual(new Set(["capital", "umlaut"]));
    expect(r.passed).toBe(true);
    expect(r.score).toBe(9);
  });

  it("does not blame speech recognition for capitals, digits or fillers", () => {
    const r = checkLine(["Ich habe zwei Kinder."], ["äh ich habe 2 kinder"], forms, "spoken");
    expect(r.problems).toEqual([]);
    expect(r.score).toBe(10);
  });

  it("uses the best of several spoken guesses", () => {
    const r = checkLine(["Wir wohnen in Wien."], ["wir wohnen im Wien", "wir wohnen in Wien"], forms, "spoken");
    expect(r.score).toBe(10);
  });

  it("marks missing and extra words", () => {
    expect(kinds(checkLine(["Mein Vater ist Arzt."], ["Vater ist Arzt."], forms))).toEqual(["missing"]);
    expect(kinds(checkLine(["Mein Vater ist Arzt."], ["Mein Vater ist ein Arzt."], forms))).toEqual(["extra"]);
  });
});

describe("scores", () => {
  it("stays between 1 and 10", () => {
    expect(scoreOf(0, 5, true)).toBe(10);
    expect(scoreOf(20, 5, false)).toBe(1);
    expect(scoreOf(0.25, 10, true)).toBe(9);
    expect(scoreOf(1, 6, false)).toBe(8);
  });

  it("averages the lines of a passage", () => {
    const a = checkLine(["Ich bin Anna."], ["Ich bin Anna."], forms);
    const b = checkLine(["Ich wohne in Wien."], ["Ich wohnt in Wien."], forms);
    const p = passageResult([a, b]);
    expect(p.passed).toBe(false);
    expect(p.score).toBe(Math.min(8, Math.round((a.score + b.score) / 2)));
  });
});

describe("the round", () => {
  const passages = [
    { id: "p1", reserve: false, lines: [{ de: ["Ich wohne in Wien."] }] },
    { id: "r1", reserve: true, lines: [{ de: ["Wir essen Brot."] }] },
    { id: "r2", reserve: true, lines: [{ de: ["Wohnst du in Graz?"] }] },
  ];

  it("picks the reserve passage that practises the mistake", () => {
    const r = checkLine(["Du wohnst in Wien."], ["Du wohne in Wien."], forms);
    const weak = weakWords(r.problems, forms);
    expect(weak.has("wohnst")).toBe(true);
    expect(pickReserve(passages, new Set(), weak)?.id).toBe("r2");
    expect(pickReserve(passages, new Set(["r2"]), weak)).toBeNull();
  });

  it("brings a failed passage back later, after a reserve one", () => {
    expect(nextQueue(["a", "b", "c", "d"], true, null)).toEqual(["b", "c", "d"]);
    expect(nextQueue(["a", "b", "c", "d"], false, null)).toEqual(["b", "c", "a", "d"]);
    expect(nextQueue(["a", "b"], false, "r")).toEqual(["r", "b", "a"]);
    expect(nextQueue(["a"], false, null)).toEqual(["a"]);
  });
});
