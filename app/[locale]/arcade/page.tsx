import { setRequestLocale } from "next-intl/server";
import { useTranslations } from "next-intl";
import ArcadeModeSwitch from "@/components/ArcadeModeSwitch";
import ArticleQuiz from "@/components/ArticleQuiz";
import PageHeader from "@/components/PageHeader";
import ArcadeHeader from "@/components/illustrations/headers/ArcadeHeader";
import ClientMessages from "@/components/ClientMessages";

export default async function ArcadePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <ClientMessages namespaces={["Arcade", "Articles", "Category", "Explain", "Ui", "Vocabulary"]}>
      <Arcade />
    </ClientMessages>
  );
}

function Arcade() {
  const t = useTranslations("Arcade");
  return (
    <div className="mx-auto w-full max-w-xl space-y-4 sm:space-y-6">
      <PageHeader compact="always" title={t("title")} subtitle={t("subtitle")} illustration={<ArcadeHeader size="100%" />} actions={<ArcadeModeSwitch />} />
      <ArticleQuiz />
    </div>
  );
}
