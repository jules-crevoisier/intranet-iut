import type { Metadata } from "next";
import NextLink from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { inTenant } from "@/server/context";
import { PrevHeader, withAccess } from "@/features/previsionnel/components/access";
import { formatDateTime, ImpactDetails, StateBadge } from "@/features/previsionnel/components/constraints/ConstraintBits";
import { DecisionPanel } from "@/features/previsionnel/components/constraints/DecisionPanel";
import { Timeline } from "@/features/previsionnel/components/constraints/Timeline";
import { PageSkeleton } from "@/features/previsionnel/components/PageSkeleton";
import { CONSTRAINT_RECURRENCE_LABEL, describeRange } from "@/features/previsionnel/lib/labels";
import { can } from "@/features/previsionnel/lib/permissions";
import { loadConstraintViews, loadTimeline } from "@/features/previsionnel/server/constraints";
import { Card } from "@/ui";

export const metadata: Metadata = { title: "Prévisionnel : instruction d’une contrainte" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  assertModuleEnabled("previsionnel");
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<><PrevHeader title="Contrainte" /><PageSkeleton /></>}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withAccess(async (ctx) => {
    const instructor = can.instruct(ctx.dbRole) || can.decideAsChef(ctx.dbRole);
    const data = await inTenant(ctx, async (tx) => {
      const base = await loadConstraintViews(tx, ctx, (s) => ({ id, ...(instructor ? { departmentId: { in: s.departmentIds } } : { teacherId: ctx.userId }) }));
      const view = base.views[0];
      if (!view) return null;
      const [timeline, others] = await Promise.all([
        loadTimeline(tx, ctx, id),
        instructor ? loadConstraintViews(tx, ctx, { teacherId: view.teacherId, status: { in: ["ACCEPTEE_DURE", "ACCEPTEE_PREFERENCE"] }, id: { not: id } }) : Promise.resolve(null),
      ]);
      return { view, timeline, others: others?.views ?? [], circuit: base.settings.circuit };
    });
    if (!data) notFound();
    const { view, timeline, others, circuit } = data;
    const own = view.teacherId === ctx.userId;
    const w = view.workflow;
    const title = own ? `${view.kindLabel}` : `${view.kindLabel} de ${view.teacherName}`;
    const overSentence = view.impact.overThreshold && view.status === "SOUMISE" && w.stage === "RESPONSABLE" && circuit.circuit === "RESPONSABLE_PUIS_CHEF" && !can.decideAsChef(ctx.dbRole)
      ? "Cette demande dépasse le seuil du département : seule la transmission au chef de département est possible, avec votre avis."
      : null;
    return (
      <>
        <PrevHeader
          title={title}
          description={`${view.rangeLabel}${view.periodCode ? `, semestre ${view.periodCode}` : ""}.`}
          crumbs={[{ label: "Contraintes", href: "/previsionnel/contraintes" }, { label: title, href: `/previsionnel/contraintes/${view.id}` }]}
        />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex flex-col gap-6">
            <Card title="Demande" headingLevel={2}>
              <p className="flex flex-wrap items-center gap-3"><StateBadge view={view} />{view.status === "SOUMISE" && view.lateDays ? <span className="font-medium text-danger-fg">En retard de {view.lateDays} jour{view.lateDays > 1 ? "s" : ""} ouvré{view.lateDays > 1 ? "s" : ""}</span> : null}</p>
              <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
                <div><dt className="text-fg-subtle">Enseignant</dt><dd className="font-medium">{view.teacherName}</dd></div>
                <div><dt className="text-fg-subtle">Caractère</dt><dd className="font-medium">{view.hardness === "DURE" ? "Obligatoire" : `Préférence, poids ${view.weight} sur 10`}</dd></div>
                <div><dt className="text-fg-subtle">Récurrence</dt><dd className="font-medium">{CONSTRAINT_RECURRENCE_LABEL[view.recurrence] ?? view.recurrence}</dd></div>
                <div><dt className="text-fg-subtle">Soumise le</dt><dd className="font-medium">{view.submittedAt ? <time dateTime={view.submittedAt}>{formatDateTime(view.submittedAt)}</time> : "Pas encore soumise"}</dd></div>
                {view.startsOn ? <div><dt className="text-fg-subtle">Dates</dt><dd className="font-medium">{view.startsOn}{view.endsOn ? ` au ${view.endsOn}` : ""}</dd></div> : null}
                <div className="sm:col-span-2"><dt className="text-fg-subtle">Motif de l’enseignant</dt><dd>{view.reason}</dd></div>
              </dl>
              {w.partial ? (
                <p className="rounded-lg border border-border bg-surface-muted p-3">
                  Décision partielle. Demande initiale : {describeRange(w.partial.initial.weekdays, w.partial.initial.startMinute, w.partial.initial.endMinute)}. Plage retenue : {describeRange(w.partial.retained.weekdays, w.partial.retained.startMinute, w.partial.retained.endMinute)}.
                </p>
              ) : null}
              {w.avis ? <p>Avis du responsable de l’emploi du temps : {w.avis}</p> : null}
            </Card>

            <Card title="Impact estimé" headingLevel={2}>
              <ImpactDetails impact={view.impact} />
            </Card>

            <Card title="Historique" headingLevel={2}>
              <Timeline events={timeline} />
            </Card>
          </div>

          <div className="flex flex-col gap-6">
            <Card title={instructor ? "Décider" : "Suite de la demande"} headingLevel={2}>
              <DecisionPanel view={view} overSentence={overSentence} />
            </Card>
            {instructor && others.length ? (
              <Card title={`Contraintes déjà acceptées pour ${view.teacherName}`} headingLevel={2}>
                <ul className="flex flex-col gap-1">
                  {others.map((o) => (
                    <li key={o.id}>
                      <NextLink href={`/previsionnel/contraintes/${o.id}`} className="font-medium text-accent underline underline-offset-[3px]">{o.kindLabel}</NextLink>
                      {` : ${o.rangeLabel}, ${o.statusLabel.toLowerCase()}.`}
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-fg-subtle">L’impact ci-dessus tient déjà compte de ces contraintes.</p>
              </Card>
            ) : null}
          </div>
        </div>
      </>
    );
  });
}
