import type { Metadata } from "next";
import { PageAdmin, type Recherche } from "@/features/administration/PageAdmin";
import { ContenuCalendrier } from "@/features/administration/sections/calendrier";

export const metadata: Metadata = { title: "Calendrier" };

export default function Page({ searchParams }: { searchParams: Promise<Recherche> }) {
  return <PageAdmin section="calendrier" titre="Calendrier" description="Jours fériés, vacances, fermetures et semaines en entreprise, avec semaines civiles et de formation." contenu={ContenuCalendrier} searchParams={searchParams} />;
}
