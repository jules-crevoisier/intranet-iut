import type { Metadata } from "next";
import { PageAdmin } from "@/features/administration/PageAdmin";
import { ContenuAnnees } from "@/features/administration/sections/annees";

export const metadata: Metadata = { title: "Années et périodes" };

export default function Page() {
  return <PageAdmin section="annees" titre="Années et périodes" description="Années universitaires, périodes et assistant d’ouverture d’une nouvelle année par duplication." contenu={ContenuAnnees} />;
}
