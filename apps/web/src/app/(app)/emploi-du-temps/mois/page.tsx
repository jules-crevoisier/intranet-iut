import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { PageHeader } from "@/ui";
import { EdtNav } from "@/features/emploi-du-temps/EdtNav";
import { MoisPage } from "@/features/emploi-du-temps/MoisPage";

export const metadata: Metadata = { title: "Emploi du temps du mois" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Emploi du temps"
        description="Le mois en un coup d’œil : chaque jour affiche ses séances, avec leur heure et leur matière."
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Emploi du temps", href: "/emploi-du-temps" }, { label: "Mois", href: "/emploi-du-temps/mois" }]}
      />
      <EdtNav current="mois" />
      <MoisPage searchParams={searchParams} />
    </div>
  );
}
