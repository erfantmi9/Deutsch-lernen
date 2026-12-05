import { describe, expect, it } from "vitest";
import { getPack, nextPack, packNumber, packVerbs, PACK_SECTIONS, VERB_PACKS } from "../lib/verbPacks";
import { verbs } from "../lib/verbs";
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
