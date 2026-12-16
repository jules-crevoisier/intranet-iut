import type { Metadata } from "next";
import { PageAdmin } from "@/features/administration/PageAdmin";
import { ContenuSalles } from "@/features/administration/sections/salles";

export const metadata: Metadata = { title: "Salles (référentiel)" };

export default function Page() {
  return <PageAdmin section="salles" titre="Salles (référentiel)" description="Création, modification, archivage et partage des salles entre départements." contenu={ContenuSalles} />;
}
