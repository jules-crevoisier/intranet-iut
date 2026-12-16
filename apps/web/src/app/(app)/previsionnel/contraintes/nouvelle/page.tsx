import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { ConstraintWizard } from "@/features/previsionnel/components/constraints/ConstraintWizard";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { can } from "@/features/previsionnel/lib/permissions";
import { loadConstraintViews } from "@/features/previsionnel/server/constraints";
import { EmptyState } from "@/ui";

export const metadata: Metadata = { title: "Prévisionnel : nouvelle contrainte" };

export default function Page({ searchParams }: { searchParams: Promise<{ brouillon?: string }> }) {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<><PrevHeader title="Nouvelle contrainte" /><PageSkeleton /></>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<{ brouillon?: string }> }) {
  const { brouillon } = await searchParams;
  return withAccess(async (ctx) => {
    const crumbs = [{ label: "Contraintes", href: "/previsionnel/contraintes" }, { label: "Nouvelle contrainte", href: "/previsionnel/contraintes/nouvelle" }];
    if (!can.isTeacher(ctx.dbRole)) {
      return (
        <>
          <PrevHeader title="Nouvelle contrainte" crumbs={crumbs} />
          <EmptyState title="Réservé aux enseignants" description="Chaque enseignant saisit ses propres contraintes. Le responsable de l’emploi du temps les instruit depuis la file d’instruction." />
        </>
      );
    }
    const { env, views } = await inTenant(ctx, (tx) => loadConstraintViews(tx, ctx, { teacherId: ctx.userId, ...(brouillon ? { id: brouillon, status: "BROUILLON" } : { id: "none" }) }));
    const periods = [...env.periods.values()].map((p) => ({ id: p.id, code: p.code })).sort((a, b) => a.code.localeCompare(b.code));
    const draft = views[0];
    return (
      <>
        <PrevHeader title={draft ? "Modifier un brouillon" : "Nouvelle contrainte"} description="Quatre étapes : type, moment, motif, puis impact estimé avant l’envoi." crumbs={crumbs} />
        {periods.length === 0 ? (
          <EmptyState title="Aucune période ouverte" description="Aucune année universitaire n’est active : vos contraintes ne peuvent pas encore être saisies." />
        ) : (
          <ConstraintWizard
            periods={periods}
            initial={draft ? { id: draft.id, periodId: periods.find((p) => p.code === draft.periodCode)?.id ?? periods[0]!.id, kind: draft.kind, recurrence: draft.recurrence, hardness: draft.hardness, weekdays: draft.weekdays, startMinute: draft.startMinute, endMinute: draft.endMinute, value: draft.value, startsOn: draft.startsOn, endsOn: draft.endsOn, reason: draft.reason } : undefined}
          />
        )}
      </>
    );
  });
}
