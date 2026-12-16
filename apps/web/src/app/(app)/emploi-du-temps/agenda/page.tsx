import type { Metadata } from "next";
import { Suspense } from "react";
import { Chargement } from "@/features/administration/commun/Chargement";
import { AgendaMois } from "@/features/agenda/AgendaMois";
import { EdtNav } from "@/features/emploi-du-temps/EdtNav";
import { assertModuleEnabled } from "@/modules/guard";
import { PageHeader } from "@/ui";

export const metadata: Metadata = { title: "Agenda des rendus – Emploi du temps" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  assertModuleEnabled("agenda");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Emploi du temps"
        description="Vos dates de rendu, oraux et évaluations, avec les vacances et les périodes d’examens. Ajoutez vos propres notes sur n’importe quel jour : elles ne sont visibles que de vous."
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Emploi du temps", href: "/emploi-du-temps" }, { label: "Agenda des rendus", href: "/emploi-du-temps/agenda" }]}
      />
      <EdtNav current="agenda" />
      <Suspense fallback={<Chargement label="Chargement de l’agenda" />}>
        <AgendaMois searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
