import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";
import { getPack, VERB_PACKS } from "@/lib/verbPacks";
import VerbPackView from "@/components/verbPacks/VerbPackView";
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
    title: `${t(`packs.items.${id}.title`)} – ${t("packs.title")} – Deutsch Lernen`,
    description: t("packs.subtitle"),
    alternates: pageAlternates(locale, `/verbs/packs/${id}`),
  };
}

export default async function VerbPackPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!getPack(id)) notFound();
  return (
    <ClientMessages namespaces={["Verbs"]}>
      <VerbPackView packId={id} />
    </ClientMessages>
  );
}
