import type { Metadata } from "next";
import { PageAdmin } from "@/features/administration/PageAdmin";
import { ContenuOrganisation } from "@/features/administration/sections/organisation";

export const metadata: Metadata = { title: "Établissement et modules" };

export default function Page() {
  return <PageAdmin section="organisation" titre="Établissement et modules" description="Arbre établissement, composantes et départements, et modules activés par nœud." contenu={ContenuOrganisation} />;
}
