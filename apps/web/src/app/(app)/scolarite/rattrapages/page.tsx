import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, Link, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import * as droits from "@/features/scolarite/permissions";
import { evaluationsRattrapables, listeRattrapages, type LigneRattrapage } from "@/features/scolarite/queries";
import { DemandeRattrapage, PlanificationRattrapage, ReponseRattrapage } from "@/features/scolarite/RattrapageForms";
import { Tableau } from "@/features/scolarite/Tableau";
import { ChargementPage, Glossaire, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Rattrapages – Scolarité" };

export default function Page() {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu />
    </Suspense>
  );
}

function BadgeRat({ l }: { l: LigneRattrapage }) {
  if (l.etat === "ACCEPTE") return <StatusBadge tone="success">Acceptée</StatusBadge>;
  if (l.etat === "REFUSE") return <StatusBadge tone="danger">{l.automatique ? "Refusée automatiquement" : "Refusée"}</StatusBadge>;
  return <StatusBadge tone="info">En attente de réponse</StatusBadge>;
}

async function Contenu() {
  const ctx = await getContext();
  const role = ctx.dbRole;
  const fi = fil("Rattrapages", "/scolarite/rattrapages");
  const etudiant = droits.estEtudiant(role);
  const { demandes, possibles } = await inTenant(ctx, async (tx) => {
    if (etudiant) return { demandes: await listeRattrapages(tx, ctx, { etudiantId: ctx.userId }), possibles: await evaluationsRattrapables(tx, ctx) };
    const mine = !droits.peutGererToutesMatieres(role);
    const matieres = mine ? (await tx.courseStaff.findMany({ where: { organizationId: ctx.organizationId, teacherId: ctx.userId }, select: { courseId: true } })).map((c) => c.courseId) : null;
    return { demandes: await listeRattrapages(tx, ctx, { matiereIds: matieres }), possibles: [] };
  });
  const colonnes: DataColumn<LigneRattrapage>[] = [
    ...(etudiant ? [] : [{ id: "e", header: "Étudiant", isRowHeader: true, cell: (l: LigneRattrapage) => <span className="font-medium">{l.etudiant}</span> }]),
    {
      id: "ev",
      header: "Évaluation",
      isRowHeader: etudiant,
      cell: (l) => (
        <>
          {etudiant ? l.evaluation : <Link href={`/scolarite/notes/${l.evaluationId}`} className="inline-block py-1">{l.evaluation}</Link>}
          <span className="block text-sm text-fg-subtle">
            {etudiant ? l.matiere : <Link href={`/previsionnel/matieres/${l.matiereId}`} className="inline-block py-1">{l.matiere}</Link>}
          </span>
        </>
      ),
    },
    { id: "d", header: "Demandée le", cell: (l) => l.creeLe },
    { id: "m", header: "Message", cell: (l) => l.motif || "—" },
    { id: "s", header: "État", cell: (l) => <BadgeRat l={l} /> },
    { id: "r", header: "Réponse", cell: (l) => l.reponse || "—" },
    { id: "p", header: "Passation", cell: (l) => (l.etat === "ACCEPTE" ? (l.planifieLe ?? "Date à fixer avec le secrétariat") : "—") },
    ...(etudiant || !droits.peutSaisirNotes(role)
      ? []
      : [
          {
            id: "a",
            header: "Action",
            cell: (l: LigneRattrapage) =>
              l.etat === "DEMANDE" ? (
                <ReponseRattrapage evaluationId={l.evaluationId} studentId={l.studentId} etudiant={l.etudiant} />
              ) : l.etat === "ACCEPTE" && droits.peutPlanifierRattrapage(role) ? (
                <PlanificationRattrapage makeUpId={l.id} etudiant={l.etudiant} deja={!!l.planifieLe} />
              ) : null,
          },
        ]),
  ];
  return (
    <PageShell>
      <PageHeader
        title="Rattrapages"
        description={etudiant ? "Demandez un rattrapage pour une évaluation manquée. L’enseignant répond, puis la date et la salle sont planifiées avec le secrétariat." : "Demandes de rattrapage de vos matières : acceptez ou refusez avec un motif."}
        breadcrumbs={fi}
      />
      <SousNav role={role} courant="/scolarite/rattrapages" />
      {etudiant ? (
        <Card title="Faire une demande">
          <p className="text-fg-muted">Un rattrapage est possible si votre absence à l’évaluation est justifiée (note « Absence justifiée »). Sans justificatif accepté, la demande est refusée automatiquement ; vous pouvez alors saisir le secrétariat pour un recours.</p>
          <DemandeRattrapage evaluations={possibles} />
        </Card>
      ) : null}
      <section aria-labelledby="liste" className="flex flex-col gap-3">
        <h2 id="liste" className="text-lg font-semibold">
          {etudiant ? "Mes demandes" : "Demandes"}
        </h2>
        <Tableau label="Demandes de rattrapage" columns={colonnes} rows={demandes} emptyState={<EmptyState title="Aucune demande de rattrapage" description="Les demandes apparaîtront ici." headingLevel={3} />} />
      </section>
      <Glossaire />
    </PageShell>
  );
}
