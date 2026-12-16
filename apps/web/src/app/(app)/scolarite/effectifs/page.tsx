import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/ui";
import * as droits from "@/features/scolarite/permissions";
import { AccesRefuse, ChargementPage, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Effectifs – Scolarité" };

export default function Page() {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu />
    </Suspense>
  );
}

const STATUT: Record<string, string> = { INSCRIT: "Inscrit", DEMISSIONNAIRE: "Démissionnaire", REDOUBLANT: "Redoublant", DIPLOME: "Diplômé" };

/** Liste des étudiants et composition des groupes de l'année en cours, dans le périmètre de l'utilisateur (son département, ou tout l'IUT). */
async function Contenu() {
  const ctx = await getContext();
  const fi = fil("Effectifs", "/scolarite/effectifs");
  if (!droits.peutVoirEffectifs(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Effectifs" breadcrumbs={fi} />
        <AccesRefuse />
      </PageShell>
    );
  const { groupes, departement } = await inTenant(ctx, async (tx) => {
    const dept = await tx.organization.findFirst({ where: { id: ctx.scopeId, organizationId: ctx.organizationId, kind: "DEPARTEMENT" }, select: { name: true } });
    const rows = await tx.group.findMany({
      where: { organizationId: ctx.organizationId, academicYear: { current: true }, ...(dept ? { departmentId: ctx.scopeId } : {}) },
      orderBy: [{ program: { name: "asc" } }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        kind: true,
        program: { select: { name: true } },
        enrollments: { select: { enrollment: { select: { status: true, regime: true, student: { select: { firstName: true, lastName: true } } } } } },
      },
    });
    return { departement: dept?.name ?? null, groupes: rows };
  });
  return (
    <PageShell>
      <PageHeader title="Effectifs" description={departement ? `Étudiants et groupes du département ${departement}.` : "Étudiants et groupes de l’IUT."} breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/effectifs" />
      {groupes.length === 0 ? (
        <EmptyState title="Aucun groupe" description="Les groupes de l’année en cours apparaîtront ici." headingLevel={2} />
      ) : (
        <div className="flex flex-col gap-4">
          {groupes.map((g) => {
            const etudiants = g.enrollments.map((e) => e.enrollment).sort((a, b) => a.student.lastName.localeCompare(b.student.lastName, "fr"));
            return (
              <Card key={g.id} title={`${g.name} · ${etudiants.length} étudiant${etudiants.length > 1 ? "s" : ""}`} headingLevel={2}>
                <p className="text-fg-muted">{g.program.name}</p>
                {etudiants.length === 0 ? (
                  <p className="text-fg-muted">Aucun étudiant dans ce groupe.</p>
                ) : (
                  <details>
                    <summary className="min-h-11 cursor-pointer py-2 font-medium">Voir la liste des étudiants</summary>
                    <ul className="flex flex-col divide-y divide-border">
                      {etudiants.map((e, i) => (
                        <li key={i} className="flex items-center justify-between gap-3 py-2">
                          <span>
                            {e.student.lastName.toUpperCase()} {e.student.firstName}
                          </span>
                          <span className="flex items-center gap-2 text-sm text-fg-muted">
                            {e.regime}
                            {e.status !== "INSCRIT" ? <StatusBadge tone="warning">{STATUT[e.status] ?? e.status}</StatusBadge> : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
