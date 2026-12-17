import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { ConstraintWizard } from "@/features/previsionnel/components/constraints/ConstraintWizard";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { can } from "@/features/previsionnel/lib/permissions";
import { loadConstraintViews } from "@/features/previsionnel/server/constraints";
import { loadWindowStates } from "@/features/previsionnel/server/windows";
import { EmptyState } from "@/ui";

export const metadata: Metadata = { title: "Prévisionnel : nouvelle contrainte" };

export default function Page({ searchParams }: { searchParams: Promise<{ brouillon?: string; matiere?: string; periode?: string }> }) {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<><PrevHeader title="Nouvelle contrainte" /><PageSkeleton /></>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<{ brouillon?: string; matiere?: string; periode?: string }> }) {
  const { brouillon, matiere, periode } = await searchParams;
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
    const { env, views, courses, groups, windows } = await inTenant(ctx, async (tx) => {
      const base = await loadConstraintViews(tx, ctx, { teacherId: ctx.userId, ...(brouillon ? { id: brouillon, status: "BROUILLON" } : { id: "none" }) });
      const staff = await tx.courseStaff.findMany({
        where: { organizationId: ctx.organizationId, teacherId: ctx.userId, course: { academicYearId: base.scope.year?.id, status: { not: "HORS_SERVICE" } } },
        select: { course: { select: { id: true, code: true, title: true } } },
        orderBy: { course: { code: "asc" } },
      });
      const groups = await tx.group.findMany({
        where: { organizationId: ctx.organizationId, academicYearId: base.scope.year?.id, departmentId: { in: base.scope.departmentIds } },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      });
      return { ...base, courses: staff.map((s) => ({ id: s.course.id, label: `${s.course.code} – ${s.course.title}` })), groups, windows: await loadWindowStates(tx, ctx, base.scope.departmentIds, base.scope.year?.id ?? null) };
    });
    const periods = [...env.periods.values()].map((p) => ({ id: p.id, code: p.code })).sort((a, b) => a.code.localeCompare(b.code));
    const draft = views[0];
    return (
      <>
        <PrevHeader title={draft ? "Modifier un brouillon" : "Nouvelle contrainte"} description="Cinq étapes : type, moment, portée, motif, puis impact estimé avant l’envoi." crumbs={crumbs} />
        {periods.length === 0 ? (
          <EmptyState title="Aucune période ouverte" description="Aucune année universitaire n’est active : vos contraintes ne peuvent pas encore être saisies." />
        ) : (
          <ConstraintWizard
            periods={periods}
            courses={courses}
            groups={groups}
            windows={windows}
            initial={
              draft
                ? { id: draft.id, periodId: draft.periodId ?? periods[0]!.id, kind: draft.kind, recurrence: draft.recurrence, hardness: draft.hardness, weekdays: draft.weekdays, startMinute: draft.startMinute, endMinute: draft.endMinute, value: draft.value, startsOn: draft.startsOn, endsOn: draft.endsOn, reason: draft.reason, scope: draft.scope, courseId: draft.courseId, sessionKind: draft.sessionKind, groupId: draft.groupId }
                : {
                    // Liens entrants : ?matiere=<courseId> limite la portée à cette matière, ?periode=<periodId> choisit le semestre.
                    periodId: periods.find((p) => p.id === periode)?.id ?? periods[0]!.id, kind: "INDISPONIBILITE", recurrence: "HEBDOMADAIRE", hardness: "DURE", weekdays: [], startMinute: null, endMinute: null, value: null, startsOn: null, endsOn: null, reason: "",
                    ...(courses.some((c) => c.id === matiere) ? { scope: "MATIERE", courseId: matiere } : { scope: "TOUTES_MATIERES", courseId: null }),
                    sessionKind: null, groupId: null,
                  }
            }
          />
        )}
      </>
    );
  });
}
