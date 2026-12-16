import type { Metadata } from "next";
import { assertModuleEnabled } from "@/modules/guard";
import { PageHeader } from "@/ui";
import { EdtNav } from "@/features/emploi-du-temps/EdtNav";
import { WeekPage, type RawSearchParams } from "@/features/emploi-du-temps/WeekPage";

export const metadata: Metadata = { title: "Emploi du temps" };

export default function Page({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Emploi du temps"
        description="Votre semaine, ou celle d’un groupe, d’un enseignant ou d’une salle. Chaque séance s’ouvre pour afficher son détail."
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Emploi du temps", href: "/emploi-du-temps" }]}
      />
      <EdtNav current="semaine" />
      <WeekPage basePath="/emploi-du-temps" searchParams={searchParams} />
    </div>
  );
}
