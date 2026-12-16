import type { Metadata } from "next";
import { PageAdmin } from "@/features/administration/PageAdmin";
import { ContenuAnnonces } from "@/features/portail/sections-annonces";

export const metadata: Metadata = { title: "Annonces" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <PageAdmin section="annonces" titre="Annonces" description="Publiez les annonces de l’établissement, affichées sur l’accueil et dans les actualités." contenu={ContenuAnnonces} searchParams={searchParams} />;
}
