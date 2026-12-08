import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";
import { getPack, VERB_PACKS } from "@/lib/verbPacks";
import VerbTableDrill from "@/components/verbPacks/VerbTableDrill";
import ClientMessages from "@/components/ClientMessages";

export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => VERB_PACKS.map((p) => ({ locale, id: p.id })));
}

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!getPack(id)) return {};
  const t = await getTranslations({ locale, namespace: "Verbs" });
  return {
    title: `${t("packs.table.title")} – ${t(`packs.items.${id}.title`)} – Deutsch Lernen`,
    description: t("packs.table.stepHint"),
    alternates: pageAlternates(locale, `/verbs/packs/${id}/table`),
    // An exercise of the pack page: the pack page is the one to index.
    robots: { index: false, follow: true },
  };
}

/** "Fill the table", step 1 of a pack, on its own page in focus mode (no site header / bottom nav, see globals.css). */
export default async function VerbTablePage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!getPack(id)) notFound();
  return (
    <ClientMessages namespaces={["Grammar", "Verbs"]}>
      <div data-focus-mode>
        <VerbTableDrill packId={id} />
      </div>
    </ClientMessages>
  );
}
