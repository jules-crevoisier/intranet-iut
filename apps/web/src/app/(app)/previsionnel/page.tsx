import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { MaquetteTable } from "@/features/previsionnel/components/MaquetteTable";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { PilotagePanel } from "@/features/previsionnel/components/Pilotage";
import { loadPilotage } from "@/features/previsionnel/server/pilotage";
import { EmptyState } from "@/ui";
import { ChartNoAxesColumn } from "lucide-react";

export const metadata: Metadata = { title: "Prévisionnel : maquette et pilotage" };

export default function Page() {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <PrevHeader title="Prévisionnel" description="Maquette de chaque semestre et parcours, équipes, progressions et services en heures équivalent TD." />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  return withAccess(async (ctx) => {
    const data = await inTenant(ctx, (tx) => loadPilotage(tx, ctx));
    const { maquette } = data;
    if (!maquette.scope.year) {
      return <EmptyState icon={ChartNoAxesColumn} title="Année non ouverte" description="Aucune année universitaire n’est ouverte pour votre département. Demandez à l’administration de l’ouvrir." />;
    }
    if (maquette.rows.length === 0) {
      return <EmptyState icon={ChartNoAxesColumn} title="Aucune matière" description="Importez la maquette ou dupliquez l’année précédente pour commencer la campagne." />;
    }
    return (
      <>
        <PilotagePanel data={data} />
        <section aria-labelledby="maquette" className="flex flex-col gap-4">
          <h2 id="maquette" className="text-lg font-semibold">Maquette de l’année {maquette.scope.year.label}</h2>
          <MaquetteTable rows={maquette.rows} periods={maquette.periods} programs={maquette.programs} coefficients={maquette.settings.hetd.coefficients} />
        </section>
      </>
    );
  });
}
