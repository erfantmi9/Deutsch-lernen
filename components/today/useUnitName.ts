"use client";

import { useTranslations } from "next-intl";

/** "Unit 3 · Food and shopping"; null = all units mixed. */
export function useUnitName(): (unit: number | null) => string {
  const t = useTranslations("Units");
  return (unit) => (unit === null ? t("allLine") : t("line", { n: unit, name: t(`names.${unit}`) }));
}
