import type { Metadata } from "next";
import { PageAdmin, type Recherche } from "@/features/administration/PageAdmin";
import { ContenuPersonnes } from "@/features/administration/sections/personnes";

export const metadata: Metadata = { title: "Annuaire des personnes" };

export default function Page({ searchParams }: { searchParams: Promise<Recherche> }) {
  return <PageAdmin section="personnes" titre="Annuaire des personnes" description="Comptes, rattachements à un ou plusieurs départements et rôles." contenu={ContenuPersonnes} searchParams={searchParams} />;
}
