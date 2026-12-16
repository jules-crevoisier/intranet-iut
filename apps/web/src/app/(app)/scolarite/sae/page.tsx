import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { EmptyState, Link, PageHeader, type DataColumn } from "@/ui";
import * as droits from "@/features/scolarite/permissions";
import { Tableau } from "@/features/scolarite/Tableau";
import { ChargementPage, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "SAÉ et projets – Scolarité" };

export default function Page() {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu />
    </Suspense>
  );
}

interface Ligne {
  id: string;
  titre: string;
  matiere: string;
  date: string;
  equipes: number;
  criteres: number;
  publiee: boolean;
}

async function Contenu() {
  const ctx = await getContext();
  const role = ctx.dbRole;
  const etudiant = droits.estEtudiant(role);
  const lignes = await inTenant(ctx, async (tx) => {
    let where: object = { organizationId: ctx.organizationId, kind: { in: ["SAE", "PROJET"] } };
    if (etudiant) where = { ...where, teams: { some: { members: { some: { studentId: ctx.userId } } } } };
    else if (!droits.peutGererToutesMatieres(role)) where = { ...where, course: { staff: { some: { teacherId: ctx.userId } } } };
    const rows = await tx.evaluation.findMany({
      where,
      include: { course: { select: { code: true, title: true } }, _count: { select: { teams: true, criteria: true } } },
      orderBy: [{ date: "asc" }, { title: "asc" }],
      take: 100,
    });
    return rows.map<Ligne>((e) => ({
      id: e.id,
      titre: e.title,
      matiere: `${e.course.code} – ${e.course.title}`,
      date: e.date ? e.date.toLocaleDateString("fr-FR", { timeZone: "UTC" }) : "—",
      equipes: e._count.teams,
      criteres: e._count.criteria,
      publiee: e.published,
    }));
  });
  const colonnes: DataColumn<Ligne>[] = [
    { id: "t", header: "SAÉ ou projet", isRowHeader: true, cell: (l) => <Link href={`/scolarite/sae/${l.id}`} className="inline-block py-1 font-medium">{l.titre}</Link> },
    { id: "m", header: "Matière", cell: (l) => l.matiere },
    { id: "d", header: "Remise", cell: (l) => l.date },
    { id: "e", header: "Équipes", cell: (l) => l.equipes },
    { id: "c", header: "Grille", cell: (l) => (l.criteres ? `${l.criteres} critère${l.criteres > 1 ? "s" : ""}` : "À définir") },
    { id: "p", header: "Notes", cell: (l) => (l.publiee ? "Publiées" : "Non publiées") },
  ];
  return (
    <PageShell>
      <PageHeader
        title="SAÉ et projets"
        description={etudiant ? "Votre équipe, votre rendu et votre résultat pour chaque SAÉ." : "Constituez les équipes, définissez la grille, notez par critère et calculez les notes individuelles."}
        breadcrumbs={fil("SAÉ et projets", "/scolarite/sae")}
      />
      <SousNav role={role} courant="/scolarite/sae" />
      <Tableau label="SAÉ et projets" columns={colonnes} rows={lignes} emptyState={<EmptyState title="Aucune SAÉ" description={etudiant ? "Vous n’êtes dans aucune équipe pour l’instant." : "Créez une évaluation de type SAÉ ou projet dans « Évaluations et notes »."} headingLevel={3} />} />
    </PageShell>
  );
}
