import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { CircuitForm } from "@/features/previsionnel/components/constraints/CircuitForm";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { can } from "@/features/previsionnel/lib/permissions";
import { loadScope, loadSettings } from "@/features/previsionnel/server/scope";
import { EmptyState } from "@/ui";

export const metadata: Metadata = { title: "Prévisionnel : circuit et seuils des contraintes" };

export default function Page() {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<><PrevHeader title="Circuit et seuils" /><PageSkeleton /></>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  return withAccess(async (ctx) => {
    const crumbs = [{ label: "Contraintes", href: "/previsionnel/contraintes" }, { label: "Circuit et seuils", href: "/previsionnel/contraintes/parametres" }];
    if (!can.instruct(ctx.dbRole) && !can.decideAsChef(ctx.dbRole)) {
      return (
        <>
          <PrevHeader title="Circuit et seuils" crumbs={crumbs} />
          <EmptyState title="Réservé à l’instruction" description="Le circuit d’instruction est paramétré par le chef de département." />
        </>
      );
    }
    const settings = await inTenant(ctx, async (tx) => loadSettings(tx, ctx, await loadScope(tx, ctx)));
    return (
      <>
        <PrevHeader title="Circuit et seuils" description="Qui décide, à partir de quel impact, et sous quel délai. Ces valeurs s’appliquent à tout le département." crumbs={crumbs} />
        <CircuitForm settings={settings.circuit} canEdit={can.settings(ctx.dbRole)} />
      </>
    );
  });
}
