import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ICONS } from "./nav/navItems";

/** Home page: everything besides today's session and the path, folded away. <details>, so it opens without JavaScript too. */
export default function AllSections({ children }: { children: ReactNode }) {
  const t = useTranslations("Today");
  return (
    <details data-home-sections className="group">
      <summary className="card flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 font-extrabold transition hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
        <h2>{t("home.allSections")}</h2>
        <span aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180">
          {ICONS.chevron}
        </span>
      </summary>
      <div className="pt-4">{children}</div>
    </details>
  );
}
