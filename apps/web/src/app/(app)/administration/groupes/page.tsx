import type { Metadata } from "next";
import { PageAdmin, type Recherche } from "@/features/administration/PageAdmin";
import { ContenuGroupes } from "@/features/administration/sections/groupes";

export const metadata: Metadata = { title: "Groupes" };

export default function Page({ searchParams }: { searchParams: Promise<Recherche> }) {
  return <PageAdmin section="groupes" titre="Groupes" description="Promotions, groupes de TD et de TP de l’année." contenu={ContenuGroupes} searchParams={searchParams} />;
}
