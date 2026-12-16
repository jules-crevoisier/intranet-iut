import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, LinkButton, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import { departementsVisibles, listerSemestres, nomComplet } from "@/features/scolarite/data";
import { DemandeDocument, RevoquerDocument } from "@/features/scolarite/DocumentsClient";
import { libelleDocument } from "@/features/scolarite/documents";
import { formaterDateHeure } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, ChargementPage, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Documents officiels – Scolarité" };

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
  reference: string;
  type: string;
  etudiant: string;
  emisLe: string;
  revoque: string | null;
}

async function Contenu() {
  const ctx = await getContext();
  const fi = fil("Documents officiels", "/scolarite/documents");
  const etudiant = droits.estEtudiant(ctx.dbRole);
  const secretariat = droits.estSecretariat(ctx.dbRole);
  if (!etudiant && !secretariat)
    return (
      <PageShell>
        <PageHeader title="Documents officiels" breadcrumbs={fi} />
        <AccesRefuse detail="Les documents officiels sont délivrés aux étudiants et par le secrétariat pédagogique." />
      </PageShell>
    );
  const data = await inTenant(ctx, async (tx) => {
    const docs = await tx.officialDocument.findMany({
      where: { organizationId: ctx.organizationId, ...(etudiant ? { studentId: ctx.userId } : {}) },
      include: { student: { select: { firstName: true, lastName: true } } },
      orderBy: { issuedAt: "desc" },
      take: 100,
    });
    const options = await listerSemestres(tx, ctx, etudiant ? null : await departementsVisibles(tx, ctx));
    let semestres = [...new Map(options.map((o) => [o.periodId, { id: o.periodId, label: o.label }])).values()];
    if (etudiant) {
      const insc = await tx.enrollment.findMany({ where: { organizationId: ctx.organizationId, studentId: ctx.userId }, select: { programId: true } });
      const progs = new Set(insc.map((i) => i.programId));
      semestres = [...new Map(options.filter((o) => progs.has(o.programId)).map((o) => [o.periodId, { id: o.periodId, label: o.label }])).values()];
    }
    const etudiants = secretariat
      ? await tx.user.findMany({ where: { organizationId: ctx.organizationId, active: true, enrollments: { some: {} } }, select: { id: true, firstName: true, lastName: true }, orderBy: [{ lastName: "asc" }, { firstName: "asc" }], take: 500 })
      : [];
    return { docs, semestres, etudiants };
  });
  const lignes: Ligne[] = data.docs.map((d) => ({
    id: d.id,
    reference: d.reference,
    type: libelleDocument(d.kind),
    etudiant: nomComplet(d.student),
    emisLe: formaterDateHeure(d.issuedAt),
    revoque: d.revokedAt ? (d.revokedReason ?? "Révoqué") : null,
  }));
  const colonnes: DataColumn<Ligne>[] = [
    { id: "ref", header: "Numéro", isRowHeader: true, cell: (l) => <span className="font-medium tabular-nums">{l.reference}</span> },
    { id: "type", header: "Document", cell: (l) => l.type },
    ...(secretariat ? [{ id: "etu", header: "Étudiant", cell: (l: Ligne) => l.etudiant } satisfies DataColumn<Ligne>] : []),
    { id: "date", header: "Émis le", cell: (l) => l.emisLe },
    { id: "etat", header: "État", cell: (l) => (l.revoque ? <StatusBadge tone="danger">Révoqué : {l.revoque}</StatusBadge> : <StatusBadge tone="success">Valable</StatusBadge>) },
    {
      id: "act",
      header: "Actions",
      cell: (l) => (
        <span className="flex flex-wrap items-center gap-2">
          <LinkButton href={`/scolarite/documents/${l.id}`} variant="secondary" aria-label={`Ouvrir le document ${l.reference}`}>
            Ouvrir
          </LinkButton>
          {secretariat && !l.revoque ? <RevoquerDocument id={l.id} reference={l.reference} /> : null}
        </span>
      ),
    },
  ];
  return (
    <PageShell>
      <PageHeader
        title="Documents officiels"
        description={etudiant ? "Établissez vos attestations et relevés de notes. Chaque document est numéroté et archivé." : "Établissez un document pour un étudiant, retrouvez les documents émis et révoquez-les si besoin."}
        breadcrumbs={fi}
      />
      <SousNav role={ctx.dbRole} courant="/scolarite/documents" />
      <Card title="Établir un document">
        <DemandeDocument semestres={data.semestres} etudiants={secretariat ? data.etudiants.map((u) => ({ id: u.id, label: `${u.lastName.toUpperCase()} ${u.firstName}` })) : undefined} />
      </Card>
      <Tableau
        label="Documents émis"
        columns={colonnes}
        rows={lignes}
        emptyState={<EmptyState icon={FileText} title="Aucun document émis" description="Les documents établis apparaîtront ici avec leur numéro." headingLevel={2} />}
      />
    </PageShell>
  );
}
