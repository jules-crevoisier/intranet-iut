import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { InstructionQueue } from "@/features/previsionnel/components/constraints/InstructionQueue";
import { MyConstraints } from "@/features/previsionnel/components/constraints/MyConstraints";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { can } from "@/features/previsionnel/lib/permissions";
import { stateFromQuery } from "@/features/previsionnel/lib/queue";
import { loadConstraintViews } from "@/features/previsionnel/server/constraints";
import { loadWindowStates } from "@/features/previsionnel/server/windows";
import { EmptyState, LinkButton } from "@/ui";

export const metadata: Metadata = { title: "Prévisionnel : contraintes des enseignants" };

type SearchParams = Promise<{ etat?: string; matiere?: string }>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<><PrevHeader title="Contraintes des enseignants" /><PageSkeleton /></>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: SearchParams }) {
  const { etat, matiere } = await searchParams;
  return withAccess(async (ctx) => {
    if (can.isTeacher(ctx.dbRole)) {
      const { views, settings, windows } = await inTenant(ctx, async (tx) => {
        const base = await loadConstraintViews(tx, ctx, { teacherId: ctx.userId });
        return { ...base, windows: await loadWindowStates(tx, ctx, base.scope.departmentIds, base.scope.year?.id ?? null) };
      });
      return (
        <>
          <PrevHeader title="Mes contraintes" description="Déclarez vos indisponibilités et préférences. Chaque demande est instruite et vous recevez la décision avec son motif." crumbs={[{ label: "Contraintes", href: "/previsionnel/contraintes" }]} />
          <MyConstraints views={views} circuit={settings.circuit} windows={windows} />
        </>
      );
    }
    if (!can.seeConstraints(ctx.dbRole)) {
      return (
        <>
          <PrevHeader title="Contraintes des enseignants" crumbs={[{ label: "Contraintes", href: "/previsionnel/contraintes" }]} />
          <EmptyState title="Accès réservé" description="Les contraintes personnelles sont instruites par le responsable de l’emploi du temps et le chef de département ; la direction et les responsables de formation les consultent." />
        </>
      );
    }
    // Un responsable de formation ne voit que les contraintes qui touchent des matières (confidentialité des autres).
    const formationOnly = ctx.dbRole === "RESPONSABLE_FORMATION";
    const decides = can.instruct(ctx.dbRole) || can.decideAsChef(ctx.dbRole);
    const { views, scope, course } = await inTenant(ctx, async (tx) => {
      const base = await loadConstraintViews(tx, ctx, (s) => ({ departmentId: { in: s.departmentIds }, status: { not: "BROUILLON" }, ...(formationOnly ? { scope: "MATIERE" as const } : {}) }));
      const course = matiere ? await tx.course.findFirst({ where: { id: matiere, organizationId: ctx.organizationId, departmentId: { in: base.scope.departmentIds } }, select: { id: true, code: true, title: true } }) : null;
      return { ...base, course };
    });
    const chef = can.decideAsChef(ctx.dbRole) && !can.instruct(ctx.dbRole);
    return (
      <>
        <PrevHeader
          title="File d’instruction des contraintes"
          description={!decides ? "Consultation des demandes du département : seuls le responsable de l’emploi du temps et le chef de département les décident." : chef ? "Demandes transmises par le responsable de l’emploi du temps : vous décidez." : "Chaque demande se décide avec un motif : acceptation dure ou pondérée, acceptation en partie, refus, ou transmission au chef au-delà du seuil."}
          crumbs={[{ label: "Contraintes", href: "/previsionnel/contraintes" }]}
          actions={
            <>
              <LinkButton href="/previsionnel/contraintes/fenetres" variant="secondary">Fenêtres de saisie</LinkButton>
              <LinkButton href="/previsionnel/contraintes/parametres" variant="secondary">Circuit et seuils</LinkButton>
            </>
          }
        />
        {scope.departmentIds.length === 0 ? <EmptyState title="Aucun département" description="Aucun département n’est rattaché à votre périmètre." /> : <InstructionQueue views={views} readOnly={!decides} initialState={stateFromQuery(etat) ?? (chef ? "chef" : undefined)} courseFilter={course ? { id: course.id, label: `${course.code} – ${course.title}` } : null} />}
      </>
    );
  });
}
