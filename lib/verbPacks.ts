import { getVerb } from "./verbs";
import type { VerbEntry } from "../types/verb";

/**
 * Verb packs: the 162 A1 verbs in small groups, learned in order. Most needed first, and verbs that share a pattern
 * (endings, a stem change, a separable prefix, a Perfekt without ge-) in one pack, so the pattern is learned once.
 * Titles and explanations: messages, Verbs.packs.items.
 *
 * Sections: "present" teaches the present-tense patterns, "perfekt" the Perfekt patterns, "vocab" adds verbs whose
 * patterns are already known. Every verb is in exactly one "present" or "vocab" pack, or else in a "perfekt" one; the
 * first four "perfekt" packs (ge-…-t, ge-…-en, sein, separable) reuse verbs already met, in their Perfekt
 * (tests/verbPacks.test.ts). A "perfekt" pack is practised in the Perfekt only (isPerfektPack). Packs are never
 * locked: the next one is only suggested.
 */
export const PACK_SECTIONS = ["present", "perfekt", "vocab"] as const;
export type PackSection = (typeof PACK_SECTIONS)[number];

export interface VerbPack {
  id: string;
  section: PackSection;
  /** Verb ids; the first is the model verb whose full table the pack page shows. */
  verbs: readonly string[];
}

export const VERB_PACKS: readonly VerbPack[] = [
  { id: "core", section: "present", verbs: ["sein", "haben", "werden", "wissen"] },
  { id: "regular-1", section: "present", verbs: ["machen", "wohnen", "lernen", "spielen", "kaufen", "brauchen", "gehen", "kommen"] },
  { id: "regular-2", section: "present", verbs: ["sagen", "fragen", "hoeren", "trinken", "schreiben", "bleiben", "verstehen"] },
  { id: "stem-t", section: "present", verbs: ["arbeiten", "antworten", "kosten", "warten", "finden", "oeffnen", "bitten"] },
  { id: "stem-s", section: "present", verbs: ["heissen", "reisen", "tanzen", "passen", "schliessen", "putzen"] },
  { id: "e-i", section: "present", verbs: ["sprechen", "essen", "nehmen", "geben", "helfen"] },
  { id: "e-ie", section: "present", verbs: ["lesen", "sehen", "treffen", "vergessen"] },
  { id: "a-ae", section: "present", verbs: ["fahren", "schlafen", "laufen", "tragen", "waschen", "gefallen", "halten"] },
  { id: "modal", section: "present", verbs: ["koennen", "muessen", "wollen", "duerfen", "moegen", "sollen"] },
  { id: "sep-daily", section: "present", verbs: ["aufstehen", "einkaufen", "anrufen", "ankommen", "mitkommen", "anfangen", "fernsehen", "abholen"] },
  { id: "sep-travel", section: "present", verbs: ["einsteigen", "aussteigen", "umsteigen", "abfahren", "zurueckkommen", "ausgehen", "umziehen"] },
  {
    id: "sep-home",
    section: "present",
    verbs: ["aufmachen", "zumachen", "anmachen", "ausmachen", "aufraeumen", "aufwachen", "einschlafen", "anziehen", "ausziehen"],
  },
  { id: "sep-forms", section: "present", verbs: ["anmelden", "ausfuellen", "ankreuzen", "zuhoeren", "aufhoeren", "ansehen"] },
  { id: "sep-people", section: "present", verbs: ["kennenlernen", "einladen", "mitbringen", "mitnehmen", "aussehen"] },
  { id: "reflexive", section: "present", verbs: ["freuen", "interessieren", "beeilen", "vorstellen", "entschuldigen"] },

  { id: "pf-regular", section: "perfekt", verbs: ["machen", "kaufen", "spielen", "lernen", "sagen", "fragen", "kochen", "arbeiten", "warten"] },
  { id: "pf-irregular", section: "perfekt", verbs: ["essen", "trinken", "schreiben", "lesen", "sehen", "nehmen", "sprechen", "finden", "schlafen"] },
  { id: "pf-sein", section: "perfekt", verbs: ["gehen", "fahren", "kommen", "fliegen", "laufen", "bleiben", "sein", "werden"] },
  {
    id: "pf-separable",
    section: "perfekt",
    verbs: ["einkaufen", "anrufen", "aufmachen", "abholen", "fernsehen", "mitbringen", "aufstehen", "ankommen", "einschlafen"],
  },
  { id: "position", section: "perfekt", verbs: ["liegen", "legen", "stehen", "stellen", "sitzen", "setzen"] },
  { id: "mixed", section: "perfekt", verbs: ["bringen", "kennen", "denken", "tun"] },
  {
    id: "ieren",
    section: "perfekt",
    verbs: ["studieren", "telefonieren", "reparieren", "buchstabieren", "fotografieren", "gratulieren", "korrigieren"],
  },
  { id: "be", section: "perfekt", verbs: ["besuchen", "bezahlen", "bestellen", "benutzen", "bekommen", "beginnen"] },
  { id: "er", section: "perfekt", verbs: ["erklaeren", "erzaehlen", "ergaenzen", "wiederholen", "unterschreiben"] },
  { id: "ver", section: "perfekt", verbs: ["verkaufen", "verdienen", "vermieten", "verlieren", "gewinnen"] },

  { id: "day", section: "vocab", verbs: ["kochen", "duschen", "baden", "fruehstuecken", "rauchen", "ueben", "suchen", "holen"] },
  { id: "money", section: "vocab", verbs: ["zahlen", "mieten", "schicken", "waehlen", "wechseln", "parken"] },
  {
    id: "opinion",
    section: "vocab",
    verbs: ["glauben", "meinen", "hoffen", "wuenschen", "lieben", "lachen", "fehlen", "gehoeren", "schmecken"],
  },
  { id: "people", section: "vocab", verbs: ["feiern", "heiraten", "schenken", "danken", "zeigen", "malen", "singen", "leben"] },
  { id: "travel", section: "vocab", verbs: ["fliegen", "schwimmen", "wandern", "uebernachten"] },
];

/** A pack of the Perfekt section: its table and practice ask the Perfekt, whatever mode the drill is set to. */
export function isPerfektPack(pack: VerbPack): boolean {
  return pack.section === "perfekt";
}

/** Correct answers out of a round (15) that complete a pack. */
export const PACK_PASS = 12;

const byId: ReadonlyMap<string, VerbPack> = new Map(VERB_PACKS.map((p) => [p.id, p]));

export function getPack(id: string | null | undefined): VerbPack | undefined {
  return id ? byId.get(id) : undefined;
}

/** 1-based position of a pack in the path. */
export function packNumber(pack: VerbPack): number {
  return VERB_PACKS.indexOf(pack) + 1;
}

export function packVerbs(pack: VerbPack): VerbEntry[] {
  return pack.verbs.map((id) => {
    const v = getVerb(id);
    if (!v) throw new Error(`Verb pack "${pack.id}": unknown verb "${id}"`);
    return v;
  });
}

/** The first pack not completed yet, in path order; undefined once all are done. */
export function nextPack(completed: readonly string[]): VerbPack | undefined {
  return VERB_PACKS.find((p) => !completed.includes(p.id));
}

export interface PackStep {
  pack: VerbPack;
  /** 1. fill the table, 2. the practice round that completes the pack. */
  step: "table" | "practice";
  href: string;
}

/** What to open next: the unfinished step of the first pack not completed yet; undefined once all are done. */
export function nextPackStep(completed: readonly string[], tablesDone: readonly string[]): PackStep | undefined {
  const pack = nextPack(completed);
  if (!pack) return undefined;
  return tablesDone.includes(pack.id)
    ? { pack, step: "practice", href: `/verbs/practice?pack=${pack.id}` }
    : { pack, step: "table", href: `/verbs/packs/${pack.id}/table` };
}

export function neighbours(pack: VerbPack): { prev?: VerbPack; next?: VerbPack } {
  const i = VERB_PACKS.indexOf(pack);
  return { prev: VERB_PACKS[i - 1], next: VERB_PACKS[i + 1] };
}
