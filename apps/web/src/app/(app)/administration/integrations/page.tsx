import type { Metadata } from "next";
import { PageAdmin } from "@/features/administration/PageAdmin";
import { ContenuIntegrations } from "@/features/administration/sections/integrations";

export const metadata: Metadata = { title: "Intégrations" };

export default function Page() {
  return <PageAdmin section="integrations" titre="Intégrations" description="Connecteurs prévus et champs de configuration : aucun n’est encore configuré." contenu={ContenuIntegrations} />;
}
