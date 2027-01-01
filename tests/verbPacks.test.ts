import { describe, expect, it } from "vitest";
import { getPack, isPerfektPack, nextPack, nextPackStep, packNumber, packVerbs, PACK_SECTIONS, VERB_PACKS } from "../lib/verbPacks";
import { getVerb, verbs } from "../lib/verbs";
import { checkPerfektTable, checkPresentTable } from "../lib/verbDrill";
import { perfektForms } from "../lib/verbs";
import type { Person } from "../types/verb";
import en from "../messages/en.json";
import fa from "../messages/fa.json";
import de from "../messages/de.json";

describe("verb packs", () => {
  it("put every verb in a pack: once outside the Perfekt section, once at most inside it", () => {
    const outside = VERB_PACKS.filter((p) => !isPerfektPack(p)).flatMap((p) => p.verbs);
    const inside = VERB_PACKS.filter(isPerfektPack).flatMap((p) => p.verbs);
    expect(new Set(outside).size).toBe(outside.length);
    expect(new Set(inside).size).toBe(inside.length);
    expect([...new Set([...outside, ...inside])].sort()).toEqual(verbs.map((v) => v.id).sort());
  });

  it("Perfekt packs: every verb has a Perfekt sentence; the four basic ones come first and reuse known verbs", () => {
    const perfektPacks = VERB_PACKS.filter(isPerfektPack);
    for (const p of perfektPacks) for (const v of packVerbs(p)) expect(v.perfektExample, `${p.id}: ${v.id}`).toBeDefined();
    expect(perfektPacks.slice(0, 4).map((p) => p.id)).toEqual(["pf-regular", "pf-irregular", "pf-sein", "pf-separable"]);
    const outside = new Set(VERB_PACKS.filter((p) => !isPerfektPack(p)).flatMap((p) => p.verbs));
    for (const p of perfektPacks.slice(0, 4)) for (const id of p.verbs) expect(outside.has(id), id).toBe(true);
    expect(packVerbs(getPack("pf-sein")!).every((v) => v.perfekt.auxiliary === "sein")).toBe(true);
    expect(packVerbs(getPack("pf-separable")!).every((v) => v.separable)).toBe(true);
    expect(packVerbs(getPack("pf-regular")!).every((v) => v.perfekt.partizip2.endsWith("t"))).toBe(true);
    expect(packVerbs(getPack("pf-irregular")!).every((v) => v.perfekt.partizip2.endsWith("en"))).toBe(true);
  });

  it("have unique ids, known verbs, small sizes and sections in order", () => {
    expect(new Set(VERB_PACKS.map((p) => p.id)).size).toBe(VERB_PACKS.length);
    for (const p of VERB_PACKS) {
      expect(() => packVerbs(p)).not.toThrow();
      expect(p.verbs.length).toBeGreaterThanOrEqual(4);
      expect(p.verbs.length).toBeLessThanOrEqual(9);
    }
    const order = VERB_PACKS.map((p) => PACK_SECTIONS.indexOf(p.section));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("have a title and an explanation in every language", () => {
    for (const messages of [en, fa, de]) {
      const items = (messages.Verbs.packs.items as Record<string, { title: string; focus: string }>);
      for (const p of VERB_PACKS) {
        expect(items[p.id]?.title, p.id).toBeTruthy();
        expect(items[p.id]?.focus, p.id).toBeTruthy();
      }
      expect(Object.keys(items).sort()).toEqual(VERB_PACKS.map((p) => p.id).sort());
    }
  });

  it("suggest the first pack not completed", () => {
    expect(nextPack([])?.id).toBe("core");
    expect(nextPack(["core", "regular-2"])?.id).toBe("regular-1");
    expect(nextPack(VERB_PACKS.map((p) => p.id))).toBeUndefined();
    expect(packNumber(getPack("regular-1")!)).toBe(2);
    expect(getPack("nope")).toBeUndefined();
    expect(getPack(null)).toBeUndefined();
  });
});

describe("fill the table in the Perfekt (checkPerfektTable)", () => {
  it("each cell is helper + participle; a wrong helper or a missing umlaut is caught", () => {
    const gehen = perfektForms(getVerb("gehen")!);
    const r = checkPerfektTable(gehen, { ich: "bin gegangen", du: "hast gegangen", er_sie_es: "ist gegangen", wir: " Sind  gegangen ", ihr: "seid", sie_Sie: "" });
    expect(r.ich.result).toBe("correct");
    expect(r.du).toEqual({ result: "wrong", expected: "bist gegangen" });
    expect(r.wir.result).toBe("correct");
    expect(r.ihr.result).toBe("wrong");
    const aufraeumen = perfektForms(getVerb("aufraeumen")!);
    expect(checkPerfektTable(aufraeumen, { ich: "habe aufgeraumt", du: "", er_sie_es: "", wir: "", ihr: "", sie_Sie: "" }).ich.result).toBe("umlaut");
  });
});

describe("fill the table (checkPresentTable)", () => {
  const inputs = (o: Partial<Record<Person, string>>) => ({ ich: "", du: "", er_sie_es: "", wir: "", ihr: "", sie_Sie: "", ...o });

  it("checks each person on its own, umlauts strictly", () => {
    const fahren = getVerb("fahren")!;
    const r = checkPresentTable(fahren, inputs({ ich: "fahre", du: "fahrst", er_sie_es: " Fährt ", wir: "fahren", ihr: "fahrt", sie_Sie: "x" }));
    expect(r.ich.result).toBe("correct");
    expect(r.du).toEqual({ result: "umlaut", expected: "fährst" });
    expect(r.er_sie_es.result).toBe("correct");
    expect(r.sie_Sie.result).toBe("wrong");
  });

  it("separable verbs: the prefix may be left out; empty cells are wrong", () => {
    const auf = getVerb("aufstehen")!;
    const r = checkPresentTable(auf, inputs({ ich: "stehe auf", du: "stehst" }));
    expect(r.ich.result).toBe("correct");
    expect(r.du).toEqual({ result: "correct", expected: "stehst auf" });
    expect(r.wir.result).toBe("wrong");
  });
});

describe("verb guides (uses, pitfalls, phrases)", () => {
  it("every verb has a complete guide: German in balanced backticks, wrong/right always as a pair", () => {
    for (const v of verbs) {
      expect(v.uses?.length ?? 0, v.id).toBeGreaterThanOrEqual(2);
      expect(v.pitfalls?.length ?? 0, v.id).toBeGreaterThanOrEqual(1);
      expect(v.phrases?.length ?? 0, v.id).toBeGreaterThanOrEqual(3);
      for (const t of [...v.uses!, ...v.pitfalls!]) {
        for (const s of [t.en, t.fa, t.de]) expect(s.split("`").length % 2, `${v.id}: ${s}`).toBe(1);
      }
      for (const p of v.pitfalls!) expect(!p.wrong, v.id).toBe(!p.right);
    }
  });
});

describe("next pack step", () => {
  const ids = VERB_PACKS.map((p) => p.id);
  it("is the table, then the practice, then the next pack; nothing once all are done", () => {
    expect(nextPackStep([], [])?.href).toBe(`/verbs/packs/${ids[0]}/table`);
    expect(nextPackStep([], [ids[0]])?.href).toBe(`/verbs/practice?pack=${ids[0]}`);
    expect(nextPackStep([ids[0]], [ids[0]])).toMatchObject({ step: "table", href: `/verbs/packs/${ids[1]}/table` });
    expect(nextPackStep(ids, [])).toBeUndefined();
  });
});
