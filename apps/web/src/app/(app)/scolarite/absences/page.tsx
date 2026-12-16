import type { Metadata } from "next";
import { FileX2 } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, Link, LinkButton, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import { lireRegles } from "@/features/scolarite/data";
import { formaterNombre } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { absencesEtudiant, absencesGroupe, mesJustificatifs, type LigneAbsence, type LigneGroupe } from "@/features/scolarite/queries";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, BadgeAbsence, ChargementPage, Chiffre, Glossaire, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";
import { SuiviDossiers } from "@/features/scolarite/SuiviDossiers";

export const metadata: Metadata = { title: "Absences – Scolarité" };

export default function Page() {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu />
    </Suspense>
  );
}

async function Contenu() {
  const ctx = await getContext();
  const role = ctx.dbRole;
  if (droits.estEtudiant(role)) return <MesAbsences />;
  if (!droits.peutVoirAbsencesGroupe(role))
    return (
      <PageShell>
        <PageHeader title="Absences" breadcrumbs={fil("Absences", "/scolarite/absences")} />
        <AccesRefuse />
      </PageShell>
    );
  const { regles, lignes } = await inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    return { regles, lignes: await absencesGroupe(tx, ctx, regles, role === "ENSEIGNANT" || role === "VACATAIRE") };
  });
  const colonnes: DataColumn<LigneGroupe>[] = [
    { id: "nom", header: "Étudiant", isRowHeader: true, sortValue: (l) => l.nom, cell: (l) => <span className="font-medium">{l.nom}</span> },
    { id: "nj", header: "Heures non justifiées", align: "end", sortValue: (l) => l.nonJustifiees, cell: (l) => formaterNombre(l.nonJustifiees, 1) },
    { id: "att", header: "Heures en attente", align: "end", sortValue: (l) => l.enAttente, cell: (l) => formaterNombre(l.enAttente, 1) },
    { id: "j", header: "Heures justifiées", align: "end", sortValue: (l) => l.justifiees, cell: (l) => formaterNombre(l.justifiees, 1) },
    { id: "n", header: "Absences et retards", align: "end", sortValue: (l) => l.nombre, cell: (l) => l.nombre },
    {
      id: "seuil",
      header: "Seuil d’alerte",
      cell: (l) => (l.auDessus ? <StatusBadge tone="warning">Seuil atteint ({regles.absences.seuilHeures} h)</StatusBadge> : <StatusBadge tone="success">Sous le seuil</StatusBadge>),
    },
  ];
  const dessus = lignes.filter((l) => l.auDessus).length;
  return (
    <PageShell>
      <PageHeader
        title="Absences"
        description={role === "ENSEIGNANT" || role === "VACATAIRE" ? "Compteurs des étudiants de vos séances. Les motifs et pièces ne sont jamais visibles ici." : "Compteurs d’heures par étudiant. Les motifs et pièces ne sont visibles que du secrétariat."}
        breadcrumbs={fil("Absences", "/scolarite/absences")}
      />
      <SousNav role={role} courant="/scolarite/absences" />
      <Card>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Chiffre label="Étudiants avec une absence" valeur={String(lignes.length)} />
          <Chiffre label="Étudiants au seuil d’alerte" valeur={String(dessus)} aide={`${regles.absences.seuilHeures} h non justifiées`} />
          <Chiffre label="Heures non justifiées au total" valeur={formaterNombre(lignes.reduce((s, l) => s + l.nonJustifiees, 0), 1)} />
        </dl>
      </Card>
      <Tableau
        label="Absences par étudiant"
        columns={colonnes}
        rows={lignes}
        defaultSort={{ column: "nj", direction: "descending" }}
        emptyState={<EmptyState title="Aucune absence enregistrée" description="Les absences apparaîtront ici dès la clôture d’un appel." headingLevel={2} />}
      />
      <Glossaire />
    </PageShell>
  );
}

async function MesAbsences() {
  const ctx = await getContext();
  const { regles, a, dossiers } = await inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    return { regles, a: await absencesEtudiant(tx, ctx, ctx.userId, regles), dossiers: await mesJustificatifs(tx, ctx) };
  });
  const colonnes: DataColumn<LigneAbsence>[] = [
    { id: "date", header: "Date", isRowHeader: true, cell: (l) => <><span className="font-medium">{l.date}</span><span className="block text-sm text-fg-subtle">{l.horaire}</span></> },
    { id: "matiere", header: "Matière", cell: (l) => (l.seanceId ? <Link href={`/cours/seance/${l.seanceId}`}>{l.matiere}<span className="sr-only"> : ouvrir la séance du {l.date}</span></Link> : l.matiere) },
    { id: "duree", header: "Durée", align: "end", cell: (l) => (l.type === "RETARD" ? `Retard de ${l.minutes} min` : `${formaterNombre(l.heures, 1)} h`) },
    { id: "statut", header: "Statut", cell: (l) => <div className="flex flex-col items-start gap-1"><BadgeAbsence statut={l.statut} />{l.complement ? <span className="text-sm text-fg-muted">Attendu : {l.complement}</span> : null}</div> },
    { id: "motif", header: "Décision", cell: (l) => l.motif || "—" },
    {
      id: "limite",
      header: "Date limite de dépôt",
      cell: (l) => (l.limite ? (l.limiteDepassee ? `Date limite dépassée le ${l.limite}` : l.limite) : "—"),
    },
    {
      id: "action",
      header: "Action",
      cell: (l) =>
        l.deposable ? (
          <LinkButton href={`/scolarite/absences/deposer?absence=${l.id}`} variant="secondary">
            Justifier<span className="sr-only"> l’absence du {l.date}</span>
          </LinkButton>
        ) : null,
    },
  ];
  const seuil = regles.absences.seuilHeures;
  return (
    <PageShell>
      <PageHeader
        title="Mes absences"
        description="Vos absences et retards, leur justification et la date limite de dépôt."
        breadcrumbs={fil("Mes absences", "/scolarite/absences")}
        actions={<LinkButton href="/scolarite/absences/deposer" variant="primary">Déposer un justificatif</LinkButton>}
      />
      <SousNav role={ctx.dbRole} courant="/scolarite/absences" />
      {seuil > 0 && a.total.nonJustifiees >= seuil ? (
        <p role="note" className="rounded-md bg-warning-soft px-3 py-2 text-warning-fg">
          Vous avez atteint {formaterNombre(a.total.nonJustifiees, 1)} h d’absence non justifiée (seuil du département : {seuil} h). Si une absence a une raison, vous pouvez encore déposer un justificatif ; le secrétariat est là pour vous aider.
        </p>
      ) : null}
      <Card title="Compteurs">
        <dl className="grid gap-4 sm:grid-cols-3">
          <Chiffre label="Heures non justifiées" valeur={formaterNombre(a.total.nonJustifiees, 1)} aide={`Seuil d’alerte : ${seuil} h`} />
          <Chiffre label="Heures en attente de décision" valeur={formaterNombre(a.total.enAttente, 1)} />
          <Chiffre label="Heures justifiées" valeur={formaterNombre(a.total.justifiees, 1)} />
        </dl>
        {a.matieres.length ? (
          <Tableau
            label="Heures d’absence par matière"
            columns={[
              { id: "m", header: "Matière", isRowHeader: true, sortValue: (m) => m.matiere, cell: (m) => m.matiere },
              { id: "nj", header: "Non justifiées (h)", align: "end", sortValue: (m) => m.nonJustifiees, cell: (m) => formaterNombre(m.nonJustifiees, 1) },
              { id: "a", header: "En attente (h)", align: "end", cell: (m) => formaterNombre(m.enAttente, 1) },
              { id: "j", header: "Justifiées (h)", align: "end", cell: (m) => formaterNombre(m.justifiees, 1) },
            ]}
            rows={a.matieres}
          />
        ) : null}
      </Card>
      <section aria-labelledby="liste" className="flex flex-col gap-3">
        <h2 id="liste" className="text-lg font-semibold">
          Détail des absences
        </h2>
        <p className="text-fg-muted">Le total des heures non justifiées ci-dessus est la somme des lignes « Non justifiée » et « Justificatif refusé » de ce tableau.</p>
        <Tableau
          label="Mes absences"
          columns={colonnes}
          rows={a.lignes}
          emptyState={<EmptyState icon={FileX2} title="Aucune absence enregistrée." description="Vos absences apparaîtront ici après chaque appel." headingLevel={3} />}
        />
      </section>
      <SuiviDossiers dossiers={dossiers} />
      <Glossaire />
    </PageShell>
  );
}
