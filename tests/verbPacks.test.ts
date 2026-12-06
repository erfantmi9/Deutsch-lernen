import { describe, expect, it } from "vitest";
import { getPack, nextPack, packNumber, packVerbs, PACK_SECTIONS, VERB_PACKS } from "../lib/verbPacks";
import { getVerb, verbs } from "../lib/verbs";
import { checkPresentTable } from "../lib/verbDrill";
import type { Person } from "../types/verb";
import en from "../messages/en.json";
import fa from "../messages/fa.json";
import de from "../messages/de.json";

describe("verb packs", () => {
  it("put every verb in exactly one pack", () => {
    const ids = VERB_PACKS.flatMap((p) => p.verbs);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(verbs.map((v) => v.id).sort());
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
