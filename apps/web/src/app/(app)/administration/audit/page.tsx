import type { Metadata } from "next";
import { PageAdmin, type Recherche } from "@/features/administration/PageAdmin";
import { ContenuAudit } from "@/features/administration/sections/audit";

export const metadata: Metadata = { title: "Journal d’audit" };

export default function Page({ searchParams }: { searchParams: Promise<Recherche> }) {
  return <PageAdmin section="audit" titre="Journal d’audit" description="Actions sensibles de l’établissement, filtrables par action, objet et période." contenu={ContenuAudit} searchParams={searchParams} />;
}
