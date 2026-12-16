import type { Metadata } from "next";
import { PageAdmin } from "@/features/administration/PageAdmin";
import { ContenuIntegrations } from "@/features/administration/sections/integrations";

export const metadata: Metadata = { title: "Intégrations" };

export default function Page() {
  return <PageAdmin section="integrations" titre="Intégrations" description="Configuration des connecteurs (SSO, scolarité, emploi du temps…). Aucun secret en clair : seulement une référence de secret." contenu={ContenuIntegrations} />;
}
