import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import * as droits from "@/features/scolarite/permissions";
import { DeclarationStage, LIBELLES_STAGE, SuiviStage } from "@/features/scolarite/StagesForms";
import { Tableau } from "@/features/scolarite/Tableau";
import { ChargementPage, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Stages – Scolarité" };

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
  etudiant: string;
  entreprise: string;
  sujet: string;
  statut: string;
  tuteur: string | null;
  tuteurNom: string;
  periode: string;
}

const fmt = (d: Date | null) => (d ? d.toLocaleDateString("fr-FR", { timeZone: "UTC" }) : "");

async function Contenu() {
  const ctx = await getContext();
  const role = ctx.dbRole;
  const etudiant = droits.estEtudiant(role);
  const gere = droits.peutGererToutesMatieres(role) || role === "ADMIN";
  const { lignes, tuteurs } = await inTenant(ctx, async (tx) => {
    const where = etudiant ? { studentId: ctx.userId } : gere ? {} : { tutorId: ctx.userId };
    const rows = await tx.internship.findMany({
      where: { organizationId: ctx.organizationId, ...where },
      include: { student: { select: { firstName: true, lastName: true } }, tutor: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    const profs = gere
      ? await tx.user.findMany({
          where: { organizationId: ctx.organizationId, memberships: { some: { role: { in: ["ENSEIGNANT", "RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT"] } } } },
          select: { id: true, firstName: true, lastName: true },
          orderBy: { lastName: "asc" },
        })
      : [];
    return {
      lignes: rows.map<Ligne>((r) => ({
        id: r.id,
        etudiant: `${r.student.firstName} ${r.student.lastName}`,
        entreprise: r.companyName,
        sujet: r.subject,
        statut: r.status,
        tuteur: r.tutorId,
        tuteurNom: r.tutor ? `${r.tutor.firstName} ${r.tutor.lastName}` : "—",
        periode: r.startsOn || r.endsOn ? `${fmt(r.startsOn)} – ${fmt(r.endsOn)}` : "—",
      })),
      tuteurs: profs.map((p) => ({ id: p.id, label: `${p.firstName} ${p.lastName}` })),
    };
  });
  const colonnes: DataColumn<Ligne>[] = [
    ...(etudiant ? [] : [{ id: "e", header: "Étudiant", isRowHeader: true, cell: (l: Ligne) => <span className="font-medium">{l.etudiant}</span> }]),
    { id: "n", header: "Entreprise", isRowHeader: etudiant, cell: (l) => <><span className="font-medium">{l.entreprise}</span><span className="block text-sm text-fg-subtle">{l.sujet}</span></> },
    { id: "p", header: "Période", cell: (l) => l.periode },
    { id: "t", header: "Tuteur pédagogique", cell: (l) => l.tuteurNom },
    {
      id: "s",
      header: "État",
      cell: (l) => <StatusBadge tone={l.statut === "ANNULE" ? "danger" : l.statut === "TERMINE" || l.statut === "CONVENTION_SIGNEE" ? "success" : "info"}>{LIBELLES_STAGE[l.statut]}</StatusBadge>,
    },
    ...(gere ? [{ id: "a", header: "Action", cell: (l: Ligne) => <SuiviStage id={l.id} entreprise={l.entreprise} statut={l.statut} tuteur={l.tuteur} tuteurs={tuteurs} /> }] : []),
  ];
  return (
    <PageShell>
      <PageHeader
        title="Stages"
        description={etudiant ? "Déclarez votre stage et suivez l’avancement de votre dossier." : gere ? "Dossiers de stage : état de la convention et tuteur pédagogique." : "Les stages dont vous êtes tuteur pédagogique."}
        breadcrumbs={fil("Stages", "/scolarite/stages")}
      />
      <SousNav role={role} courant="/scolarite/stages" />
      {etudiant ? (
        <Card title="Déclarer un stage" headingLevel={2}>
          <DeclarationStage />
        </Card>
      ) : null}
      <section aria-labelledby="liste" className="flex flex-col gap-3">
        <h2 id="liste" className="text-lg font-semibold">
          {etudiant ? "Mes stages" : "Dossiers"}
        </h2>
        <Tableau label="Stages" columns={colonnes} rows={lignes} emptyState={<EmptyState title="Aucun stage" description="Les dossiers de stage apparaîtront ici." headingLevel={3} />} />
      </section>
    </PageShell>
  );
}
