import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { WindowsManager } from "@/features/previsionnel/components/constraints/WindowsManager";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { can } from "@/features/previsionnel/lib/permissions";
import { loadWindows } from "@/features/previsionnel/server/windows";
import { EmptyState } from "@/ui";

export const metadata: Metadata = { title: "Prévisionnel : fenêtres de saisie des contraintes" };

export default function Page() {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<><PrevHeader title="Fenêtres de saisie" /><PageSkeleton /></>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  return withAccess(async (ctx) => {
    const crumbs = [{ label: "Contraintes", href: "/previsionnel/contraintes" }, { label: "Fenêtres de saisie", href: "/previsionnel/contraintes/fenetres" }];
    const canManage = can.manageWindows(ctx.dbRole);
    if (!canManage && ctx.dbRole !== "DIRECTION") {
      return (
        <>
          <PrevHeader title="Fenêtres de saisie" crumbs={crumbs} />
          <EmptyState title="Réservé au pilotage" description="Le responsable de l’emploi du temps et le chef de département ouvrent, prolongent et verrouillent les fenêtres de saisie." />
        </>
      );
    }
    const data = await inTenant(ctx, (tx) => loadWindows(tx, ctx));
    return (
      <>
        <PrevHeader title="Fenêtres de saisie" description="Période pendant laquelle les enseignants déclarent leurs contraintes. Après le verrouillage du jeu, toute nouvelle demande est marquée comme tardive." crumbs={crumbs} />
        {data.scope.year ? <WindowsManager data={data} canManage={canManage} /> : <EmptyState title="Année non ouverte" description="Aucune année universitaire n’est ouverte pour votre périmètre." />}
      </>
    );
  });
}
