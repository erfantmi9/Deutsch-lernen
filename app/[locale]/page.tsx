import { setRequestLocale } from "next-intl/server";
import { useTranslations } from "next-intl";
import Greeting from "@/components/Greeting";
import HomeGoal from "@/components/HomeGoal";
import UnitList from "@/components/UnitList";
import TodayCard from "@/components/TodayCard";
import AllSections from "@/components/AllSections";
import ModuleCards from "@/components/ModuleCards";
import { dialogues } from "@/lib/dialogues";
import { grammarExercises } from "@/lib/grammar";
import { readingTexts } from "@/lib/reading";
import Footer from "@/components/nav/Footer";
import ClientMessages from "@/components/ClientMessages";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <ClientMessages namespaces={["Home", "Path", "Today", "Units"]}>
      <Home />
      <Footer locale={locale} />
    </ClientMessages>
  );
}

function Home() {
  const t = useTranslations("Home");
  return (
    <div className="space-y-10">
      <div className="space-y-5 pt-2">
        <header className="space-y-1">
          <Greeting />
          <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">{t("title")}</h1>
          <p className="text-text-muted">{t("subtitle")}</p>
        </header>
        <TodayCard />
      </div>

      <UnitList />
      <HomeGoal />
      <AllSections>
        <ModuleCards grammarTotal={grammarExercises.length} dialogueTotal={dialogues.length} readingTotal={readingTexts.length} />
      </AllSections>
    </div>
  );
}
