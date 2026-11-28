import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { getChangedPersons, getVerb } from "@/lib/verbs";
import type { VerbEntry, VerbType } from "@/types/verb";

/**
 * One colour per verb type, used only as a small dot + label (on the card and in the type filter).
 * Irregular is orange, not red: red reads as "wrong" everywhere else in the app.
 */
export const VERB_TYPE_STYLE: Record<VerbType, { dot: string; text: string }> = {
  regular: { dot: "bg-accent-green", text: "text-das-ink" },
  irregular: { dot: "bg-role-manner-edge", text: "text-warning" },
  modal: { dot: "bg-der", text: "text-der-ink" },
  separable: { dot: "bg-role-object-edge", text: "text-text-muted" },
  reflexive: { dot: "bg-role-place-edge", text: "text-text-muted" },
};

/** The vowel(s) the stem changes to, e.g. "a→ä" → "ä", "ö→a (sg.)" → "a". */
function changedVowel(stemChange: string): string {
  return stemChange.split("→")[1]?.replace(/\s*\(.*\)\s*/, "").trim() ?? "";
}

/** Wraps the first occurrence of `part` in `text` with a highlight. */
function mark(text: string, part: string, className: string): ReactNode {
  const i = part ? text.indexOf(part) : -1;
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <span className={className}>{part}</span>
      {text.slice(i + part.length)}
    </>
  );
}

const PREFIX = "text-role-object-edge";
const SICH = "text-role-place-edge";
const VOWEL = "font-extrabold text-role-manner-edge underline decoration-2 underline-offset-[3px]";

/** The infinitive with its anatomy: sich / separable prefix / stem / -en ending. */
function Infinitive({ verb }: { verb: VerbEntry }) {
  let rest = verb.infinitive;
  let sich: string | null = null;
  if (rest.startsWith("sich ")) {
    sich = "sich ";
    rest = rest.slice(5);
  }
  let prefix: string | null = null;
  if (verb.separable && rest.startsWith(verb.separable.prefix)) {
    prefix = verb.separable.prefix;
    rest = rest.slice(prefix.length);
  }
  const ending = rest.endsWith("en") && rest.length > 3 ? "en" : "";
  const stem = ending ? rest.slice(0, -2) : rest;
  return (
    <bdi dir="ltr" lang="de">
      {sich && <span className={`font-bold ${SICH}`}>{sich}</span>}
      {prefix && <span className={PREFIX}>{prefix}</span>}
      {stem}
      {ending && <span className="font-bold text-text-muted/70">{ending}</span>}
    </bdi>
  );
}

/** "er fährt" / "er steht … auf" / "er freut sich", with the part to notice coloured. */
function PresentForm({ verb }: { verb: VerbEntry }) {
  const form = verb.present.er_sie_es;
  const changed = getChangedPersons(verb).includes("er_sie_es");
  let body: ReactNode = form;
  if (changed && verb.stemChange) body = mark(form, changedVowel(verb.stemChange), VOWEL);
  else if (verb.type === "reflexive") body = mark(form, "sich", SICH);
  return (
    <>
      {body}
      {verb.separable && <span className={PREFIX}> … {verb.separable.prefix}</span>}
    </>
  );
}

/** "er hat gemacht" / "er ist gefahren" / "er hat sich gefreut"; a sein auxiliary stands out. */
function PerfektForm({ verb }: { verb: VerbEntry }) {
  const aux = getVerb(verb.perfekt.auxiliary)?.present.er_sie_es ?? verb.perfekt.auxiliary;
  const p2 = verb.perfekt.partizip2;
  const prefix = verb.separable && p2.startsWith(verb.separable.prefix) ? verb.separable.prefix : "";
  return (
    <>
      <span
        className={
          verb.perfekt.auxiliary === "sein"
            ? "rounded-md bg-primary-soft px-1 font-extrabold text-primary"
            : "font-semibold text-text-muted"
        }
      >
        {aux}
      </span>{" "}
      {verb.type === "reflexive" && <span className={SICH}>sich </span>}
      {prefix && <span className={PREFIX}>{prefix}</span>}
      {p2.slice(prefix.length)}
    </>
  );
}

type TipKey = "separable" | "stemChange" | "stemChangeSg" | "sein" | "modal" | "reflexive" | "irregular" | "regular";

/** The one or two things to remember about this verb, most important first. */
function tipsFor(verb: VerbEntry): { key: TipKey; values: Record<string, string> }[] {
  const tips: { key: TipKey; values: Record<string, string> }[] = [];
  if (verb.separable) tips.push({ key: "separable", values: { prefix: verb.separable.prefix } });
  if (verb.stemChange) {
    const change = verb.stemChange.replace(/\s*\(.*\)\s*/, "").replace("→", " → ");
    tips.push({ key: verb.stemChange.includes("(sg.)") ? "stemChangeSg" : "stemChange", values: { change } });
  }
  if (verb.perfekt.auxiliary === "sein") tips.push({ key: "sein", values: {} });
  if (verb.type === "modal") tips.push({ key: "modal", values: {} });
  if (verb.type === "reflexive") tips.push({ key: "reflexive", values: {} });
  if (verb.type === "irregular" && tips.length === 0) tips.push({ key: "irregular", values: { partizip: verb.perfekt.partizip2 } });
  if (tips.length === 0) tips.push({ key: "regular", values: {} });
  return tips.slice(0, 2);
}

const TIP_ICON: Record<TipKey, string> = {
  separable: "✂️",
  stemChange: "🔁",
  stemChangeSg: "🔁",
  sein: "🚶",
  modal: "🧩",
  reflexive: "🪞",
  irregular: "⚡",
  regular: "✅",
};

/**
 * A verb in the list, built around the question "what do I need to know to use it?":
 * the infinitive (prefix / stem / ending), its translation, the present and Perfekt as tiny German sentences with the
 * tricky part coloured, and one or two short tips. Usage level is shown by the list's group headers.
 */
export default function VerbCard({
  verb,
  href,
  locale,
  needsPractice,
}: {
  verb: VerbEntry;
  href: string;
  locale: "en" | "fa" | "de";
  needsPractice: boolean;
}) {
  const t = useTranslations("Verbs");
  const style = VERB_TYPE_STYLE[verb.type];
  const de = (chunks: ReactNode) => (
    <bdi dir="ltr" lang="de" className="font-extrabold">
      {chunks}
    </bdi>
  );

  return (
    <Link
      href={href}
      className="card group flex h-full flex-col gap-3 p-4 text-start transition duration-150 hover:-translate-y-0.5 hover:border-primary hover:shadow-lift focus-visible:-translate-y-0.5"
    >
      {/* Type + practice flag */}
      <span className="flex items-center justify-between gap-2 text-xs font-bold">
        <span data-usage={verb.usage} className={`inline-flex items-center gap-1.5 ${style.text}`}>
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${style.dot}`} />
          {t(`types.${verb.type}`)}
        </span>
        {needsPractice && (
          <span className="rounded-full bg-danger-soft px-2 py-0.5 text-danger">
            <span aria-hidden="true">🎯 </span>
            {t("needsPractice")}
          </span>
        )}
      </span>

      {/* Infinitive + meaning */}
      <span className="-mt-1 block">
        <span className="block text-2xl font-extrabold leading-tight tracking-tight">
          <Infinitive verb={verb} />
        </span>
        <span className="block truncate text-sm text-text-muted">{verb.translations[locale === "de" ? "en" : locale]}</span>
      </span>

      {/* Now → before, as two tiny sentences on a timeline */}
      <span className="relative block space-y-2 rounded-2xl bg-surface-2 px-3 py-2.5">
        <span aria-hidden="true" className="absolute bottom-9 start-[1.03rem] top-[1.1rem] w-px bg-border" />
        {(
          [
            ["tabs.praesens", <PresentForm key="p" verb={verb} />, "bg-primary"],
            ["tabs.perfekt", <PerfektForm key="k" verb={verb} />, "bg-surface-2 ring-2 ring-text-muted/60"],
          ] as const
        ).map(([label, form, dot]) => (
          <span key={label} className="relative flex gap-2.5">
            <span aria-hidden="true" className={`mt-[0.35rem] h-2 w-2 shrink-0 rounded-full ${dot}`} />
            <span className="min-w-0">
              <span className="block text-[0.7rem] font-bold leading-4 text-text-muted">{t(label)}</span>
              <bdi dir="ltr" lang="de" className="block text-base font-bold rtl:text-right">
                <span className="font-normal text-text-muted">er </span>
                {form}
              </bdi>
            </span>
          </span>
        ))}
      </span>

      {/* What to remember */}
      <span className="mt-auto flex flex-col gap-1 text-sm">
        {tipsFor(verb).map(({ key, values }) => (
          <span key={key} className="flex items-start gap-2">
            <span aria-hidden="true" className="w-5 shrink-0 text-center">
              {TIP_ICON[key]}
            </span>
            <span className={key === "regular" ? "text-text-muted" : ""}>{t.rich(`tips.${key}`, { ...values, de })}</span>
          </span>
        ))}
      </span>
    </Link>
  );
}
