import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";
import VerbPacksIndex from "@/components/verbPacks/VerbPacksIndex";
import ClientMessages from "@/components/ClientMessages";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Verbs" });
  return {
    title: `${t("packs.title")} – Deutsch Lernen`,
    description: t("packs.subtitle"),
    alternates: pageAlternates(locale, "/verbs/packs"),
  };
}

export default async function VerbPacksPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <ClientMessages namespaces={["Verbs"]}>
      <VerbPacksIndex />
    </ClientMessages>
  );
}
