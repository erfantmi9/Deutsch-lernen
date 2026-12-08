import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { pageAlternates } from "@/lib/seo";
import { getVerb } from "@/lib/verbs";
import VerbDetail from "@/components/VerbDetail";
import ClientMessages from "@/components/ClientMessages";

// Not prerendered: each verb page is rendered on its first visit and then served from Vercel's cache like a static page
// (ISR). Prerendering every verb in every language made this route the largest part of each deployment, and Vercel
// keeps the last deployments' files. An unknown id still gets a 404 (notFound below).
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const verb = getVerb(id);
  if (!verb) return {};
  return {
    title: `${verb.infinitive} – Deutsch Lernen`,
    description: `${verb.infinitive}: ${verb.translations.en}`,
    alternates: pageAlternates(locale, `/verbs/${id}`),
  };
}

export default async function VerbPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const verb = getVerb(id);
  if (!verb) notFound();

  // The whole body is in the static HTML; only VerbDetail's filter-dependent links read ?type= (own Suspense boundaries).
  return (
    <ClientMessages namespaces={["Review", "Speech", "Verbs"]}>
      <VerbDetail verb={verb} />
    </ClientMessages>
  );
}
