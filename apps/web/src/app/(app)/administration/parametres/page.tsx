import type { Metadata } from "next";
import { PageAdmin } from "@/features/administration/PageAdmin";
import { ContenuParametres } from "@/features/administration/sections/parametres";

export const metadata: Metadata = { title: "Paramètres" };

export default function Page() {
  return <PageAdmin section="parametres" titre="Paramètres" description="Grille de créneaux, vocabulaire et règles de l’établissement." contenu={ContenuParametres} />;
}
