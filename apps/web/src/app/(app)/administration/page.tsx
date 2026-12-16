import type { Metadata } from "next";
import { PageAdmin } from "@/features/administration/PageAdmin";
import { ContenuTableau } from "@/features/administration/sections/tableau";

export const metadata: Metadata = { title: "Administration" };

export default function Page() {
  return <PageAdmin section="tableau" titre="Administration" description="Vue d’ensemble de l’établissement : modules, comptes et dernières actions." contenu={ContenuTableau} />;
}
