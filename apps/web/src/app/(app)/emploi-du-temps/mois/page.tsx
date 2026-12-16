import type { Metadata } from "next";
import { Suspense } from "react";
import { Chargement } from "@/features/administration/commun/Chargement";
import { AgendaMois } from "@/features/agenda/AgendaMois";
import { EdtNav } from "@/features/emploi-du-temps/EdtNav";
import { assertModuleEnabled } from "@/modules/guard";
import { PageHeader } from "@/ui";

export const metadata: Metadata = { title: "Calendrier du mois – Emploi du temps" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Emploi du temps" breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Emploi du temps", href: "/emploi-du-temps" }, { label: "Mois", href: "/emploi-du-temps/mois" }]} />
      <EdtNav current="mois" />
      <Suspense fallback={<Chargement label="Chargement du calendrier" />}>
        <AgendaMois searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
