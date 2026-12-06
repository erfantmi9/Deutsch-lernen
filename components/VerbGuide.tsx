"use client";

import { Fragment } from "react";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { VerbEntry } from "@/types/verb";
import SpeakButton from "./SpeakButton";

/** German inside an explanation is written in `backticks`: shown left to right, bold, as German. */
export function DeText({ text }: { text: string }) {
  const parts = text.split("`");
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <bdi key={i} dir="ltr" lang="de" className="font-extrabold">
            {p}
          </bdi>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

function Section({ id, icon, title, children }: { id: string; icon: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card space-y-3 p-4 sm:p-5">
      <h2 id={id} className="flex items-center gap-2 text-lg font-extrabold">
        <span aria-hidden="true">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Under the verb's table: where you need it in daily life, the exceptions and usual mistakes (with a wrong and a right
 * sentence), and ready-made phrases. Each part only when the verb has it.
 */
export default function VerbGuide({ verb }: { verb: VerbEntry }) {
  const t = useTranslations("Verbs.guide");
  const locale = useLocale() as "en" | "fa" | "de";
  const { uses, pitfalls, phrases } = verb;
  if (!uses?.length && !pitfalls?.length && !phrases?.length) return null;
  // Phrase translations: the German UI shows the English one, as everywhere for verbs (translations has en and fa).
  const tr = (x: { en: string; fa: string }) => x[locale === "de" ? "en" : locale];

  return (
    <div data-verb-guide className="space-y-4">
      {uses && uses.length > 0 && (
        <Section id="verb-uses" icon="🏠" title={t("uses")}>
          <ul className="space-y-2">
            {uses.map((u, i) => (
              <li key={i} className="flex gap-2 leading-relaxed">
                <span aria-hidden="true" className="text-primary">
                  •
                </span>
                <span>
                  <DeText text={u[locale]} />
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {pitfalls && pitfalls.length > 0 && (
        <Section id="verb-pitfalls" icon="⚠️" title={t("pitfalls")}>
          <ul className="space-y-3">
            {pitfalls.map((p, i) => (
              <li key={i} className="space-y-2 rounded-2xl bg-surface-2 p-3">
                <p className="leading-relaxed">
                  <DeText text={p[locale]} />
                </p>
                {p.wrong && p.right && (
                  <div dir="ltr" lang="de" className="space-y-1 rtl:text-right">
                    <p className="text-danger">
                      <span aria-hidden="true">✗ </span>
                      <span className="sr-only">{t("wrong")}: </span>
                      <span className="line-through decoration-2">{p.wrong}</span>
                    </p>
                    <p className="font-bold text-success">
                      <span aria-hidden="true">✓ </span>
                      <span className="sr-only">{t("right")}: </span>
                      {p.right}
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {phrases && phrases.length > 0 && (
        <Section id="verb-phrases" icon="💬" title={t("phrases")}>
          <ul className="divide-y divide-border">
            {phrases.map((p, i) => (
              <li key={i} className="flex items-center gap-3 py-2">
                <SpeakButton text={p.de} plain />
                <span className="min-w-0 flex-1">
                  <bdi dir="ltr" lang="de" className="block font-extrabold rtl:text-right">
                    {p.de}
                  </bdi>
                  <span className="block text-sm text-text-muted">{tr(p)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
