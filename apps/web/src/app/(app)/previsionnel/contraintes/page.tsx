import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { InstructionQueue } from "@/features/previsionnel/components/constraints/InstructionQueue";
import { MyConstraints } from "@/features/previsionnel/components/constraints/MyConstraints";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { can } from "@/features/previsionnel/lib/permissions";
import { loadConstraintViews } from "@/features/previsionnel/server/constraints";
import { EmptyState, LinkButton } from "@/ui";

export const metadata: Metadata = { title: "Prévisionnel : contraintes des enseignants" };

export default function Page() {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<><PrevHeader title="Contraintes des enseignants" /><PageSkeleton /></>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  return withAccess(async (ctx) => {
    if (can.isTeacher(ctx.dbRole)) {
      const { views, settings } = await inTenant(ctx, (tx) => loadConstraintViews(tx, ctx, { teacherId: ctx.userId }));
      return (
        <>
          <PrevHeader title="Mes contraintes" description="Déclarez vos indisponibilités et préférences. Chaque demande est instruite et vous recevez la décision avec son motif." crumbs={[{ label: "Contraintes", href: "/previsionnel/contraintes" }]} />
          <MyConstraints views={views} circuit={settings.circuit} />
        </>
      );
    }
    if (!can.instruct(ctx.dbRole) && !can.decideAsChef(ctx.dbRole)) {
      return (
        <>
          <PrevHeader title="Contraintes des enseignants" crumbs={[{ label: "Contraintes", href: "/previsionnel/contraintes" }]} />
          <EmptyState title="Réservé à l’instruction" description="Les contraintes sont instruites par le responsable de l’emploi du temps et le chef de département." />
        </>
      );
    }
    const { views, scope } = await inTenant(ctx, (tx) => loadConstraintViews(tx, ctx, (s) => ({ departmentId: { in: s.departmentIds }, status: { not: "BROUILLON" } })));
    const chef = can.decideAsChef(ctx.dbRole) && !can.instruct(ctx.dbRole);
    return (
      <>
        <PrevHeader
          title="File d’instruction des contraintes"
          description={chef ? "Demandes transmises par le responsable de l’emploi du temps : vous décidez." : "Chaque demande se décide avec un motif : acceptation dure ou pondérée, refus, réduction, ou transmission au chef au-delà du seuil."}
          crumbs={[{ label: "Contraintes", href: "/previsionnel/contraintes" }]}
          actions={<LinkButton href="/previsionnel/contraintes/parametres" variant="secondary">Circuit et seuils</LinkButton>}
        />
        {scope.departmentIds.length === 0 ? <EmptyState title="Aucun département" description="Aucun département n’est rattaché à votre périmètre." /> : <InstructionQueue views={views} />}
      </>
    );
  });
}
