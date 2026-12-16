import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, EmptyState, LinkButton, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { organisationExamen, type SalleExamen, type TableExamen } from "@/features/scolarite/examen-queries";
import { libelleIncident, placesUtiles } from "@/features/scolarite/examen-salle";
import { AjouterSalleForm, Convoquer, EmargerBouton, GenererTables, IncidentForm, RetirerSalle, RetirerSurveillant, SurveillantForm } from "@/features/scolarite/ExamenForms";
import { formaterDate, formaterDateHeure, formaterHeure } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, ChargementPage, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Organisation d’une épreuve – Scolarité" };

export default function Page({ params }: { params: Promise<{ evaluationId: string }> }) {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu params={params} />
    </Suspense>
  );
}

async function Contenu({ params }: { params: Promise<{ evaluationId: string }> }) {
  const { evaluationId } = await params;
  const ctx = await getContext();
  const gestion = droits.estGestion(ctx.dbRole);
  const fi = [...fil("Calendrier des examens", "/scolarite/examens"), { label: "Organisation", href: `/scolarite/examens/${evaluationId}` }];
  const data = await inTenant(ctx, async (tx) => {
    const org = await organisationExamen(tx, ctx, evaluationId);
    if (!org) return null;
    const surveille = org.salles.some((s) => s.surveillants.some((x) => x.userId === ctx.userId));
    if (!gestion && !surveille) return { refus: true as const };
    const utilisees = new Set(org.salles.map((s) => s.salle.id));
    const salles = gestion ? await tx.room.findMany({ where: { organizationId: ctx.organizationId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, capacity: true, accessiblePmr: true } }) : [];
    const enseignants = gestion ? await tx.user.findMany({ where: { organizationId: ctx.organizationId, active: true, teacherProfile: { isNot: null } }, orderBy: { lastName: "asc" }, select: { id: true, firstName: true, lastName: true } }) : [];
    return {
      org,
      salles: salles.filter((s) => !utilisees.has(s.id)).map((s) => ({ id: s.id, label: `${s.name} (${s.capacity} places${s.accessiblePmr ? ", accessible" : ""})` })),
      enseignants: enseignants.map((u) => ({ id: u.id, label: `${u.lastName} ${u.firstName}` })),
    };
  });
  if (!data || "refus" in data)
    return (
      <PageShell>
        <PageHeader title="Organisation d’une épreuve" breadcrumbs={fi} />
        {data ? <AccesRefuse detail="Seuls la gestion et les surveillants de l’épreuve y ont accès." /> : <EmptyState title="Épreuve introuvable" description="Cette évaluation n’existe pas." />}
      </PageShell>
    );
  const { org, salles, enseignants } = data;
  const convoque = org.salles.some((s) => s.convoqueLe);
  const places = org.salles.reduce((n, s) => n + placesUtiles({ capacite: s.salle.capacite, alterne: s.alterne }), 0);
  const pret = org.salles.length > 0 && org.sansTable.length === 0 && org.salles.every((s) => s.tables.length > 0);

  return (
    <PageShell>
      <PageHeader
        title={org.ev.titre}
        description={`${org.ev.matiere}${org.ev.date ? `, le ${formaterDate(org.ev.date)}` : ""}. ${org.nbConcernes} étudiant${org.nbConcernes > 1 ? "s" : ""} concerné${org.nbConcernes > 1 ? "s" : ""}.`}
        breadcrumbs={fi}
      />
      <SousNav role={ctx.dbRole} courant="/scolarite/examens" />
      {!org.ev.date ? <p role="alert" className="rounded-md bg-warning-soft px-3 py-2 text-warning-fg">Cette évaluation n’a pas de date : datez-la dans « Évaluations et notes » avant d’organiser les salles.</p> : null}

      {gestion ? (
        <Card title="État de l’organisation" headingLevel={2}>
          <ul className="flex flex-col gap-2">
            <li className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={org.salles.length ? "success" : "warning"}>{org.salles.length ? "Salles prévues" : "Aucune salle"}</StatusBadge>
              <span>
                {org.salles.length} salle{org.salles.length > 1 ? "s" : ""}, {places} place{places > 1 ? "s" : ""} utile{places > 1 ? "s" : ""} pour {org.nbConcernes} étudiant{org.nbConcernes > 1 ? "s" : ""}.
              </span>
            </li>
            <li className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={pret ? "success" : "warning"}>{pret ? "Plan de salle complet" : "Plan de salle à faire"}</StatusBadge>
              {org.sansTable.length ? <span>{org.sansTable.length} étudiant{org.sansTable.length > 1 ? "s" : ""} sans table.</span> : null}
            </li>
            <li className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={org.salles.length && org.salles.every((s) => s.surveillants.length >= s.requis) ? "success" : "warning"}>
                {org.salles.length && org.salles.every((s) => s.surveillants.length >= s.requis) ? "Surveillants au complet" : "Surveillants à affecter"}
              </StatusBadge>
              <span>Deux surveillants par salle au minimum, un de plus par tranche de trente étudiants.</span>
            </li>
            <li className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={convoque ? "success" : "neutral"}>{convoque ? "Convocations envoyées" : "Pas encore convoqué"}</StatusBadge>
            </li>
          </ul>
          <div className="flex flex-wrap gap-3">
            <GenererTables evaluationId={org.ev.id} refait={org.salles.some((s) => s.tables.length > 0)} />
            <Convoquer evaluationId={org.ev.id} dejaFait={convoque} />
          </div>
        </Card>
      ) : null}

      {org.salles.map((s) => (
        <BlocSalle key={s.id} s={s} gestion={gestion} evaluationId={org.ev.id} enseignants={enseignants} moi={ctx.userId} />
      ))}

      {gestion ? (
        <Card title="Ajouter une salle" headingLevel={2}>
          <AjouterSalleForm evaluationId={org.ev.id} salles={salles} />
        </Card>
      ) : null}
    </PageShell>
  );
}

function BlocSalle({ s, gestion, evaluationId, enseignants, moi }: { s: SalleExamen; gestion: boolean; evaluationId: string; enseignants: { id: string; label: string }[]; moi: string }) {
  const peutTenir = gestion || s.surveillants.some((x) => x.userId === moi);
  const signes = s.tables.filter((t) => t.signeLe).length;
  const colonnes: DataColumn<TableExamen>[] = [
    { id: "n", header: "Table", isRowHeader: true, cell: (t) => <span className="font-semibold tabular-nums">{t.numero}</span> },
    { id: "e", header: "Étudiant", cell: (t) => t.nom },
    { id: "num", header: "N° étudiant", cell: (t) => t.numeroEtudiant || "Non renseigné" },
    {
      id: "d",
      header: "Durée",
      cell: (t) => (
        <>
          {t.duree} min{t.duree > s.duree ? <span className="block text-sm text-fg-muted">temps majoré</span> : null}
        </>
      ),
    },
    { id: "a", header: "Place", cell: (t) => (t.adapte ? <StatusBadge tone="info">Adaptée</StatusBadge> : "Standard") },
    { id: "s", header: "Émargement", cell: (t) => (t.signeLe ? <StatusBadge tone="success">Présent à {formaterHeure(t.signeLe)}</StatusBadge> : <StatusBadge tone="neutral">Pas émargé</StatusBadge>) },
    ...(peutTenir ? [{ id: "act", header: "Action", cell: (t: TableExamen) => <EmargerBouton seatId={t.id} nom={t.nom} signe={!!t.signeLe} /> } satisfies DataColumn<TableExamen>] : []),
  ];
  return (
    <Card
      title={`Salle ${s.salle.nom}, ${formaterHeure(s.debut)} (${s.duree} min)`}
      headingLevel={2}
      actions={
        <div className="flex flex-wrap gap-2">
          {s.tables.length ? <LinkButton href={`/scolarite/examens/${evaluationId}/imprimer/${s.id}`} variant="secondary">Feuille d’émargement et PV</LinkButton> : null}
          {gestion ? <RetirerSalle planId={s.id} nom={s.salle.nom} /> : null}
        </div>
      }
    >
      <p className="text-fg-muted">
        {s.salle.capacite} places{s.alterne ? ", placement une table sur deux" : ""}{s.salle.accessible ? ", salle accessible" : ""}. {s.tables.length} étudiant{s.tables.length > 1 ? "s" : ""} placé{s.tables.length > 1 ? "s" : ""}, {signes} émargé{signes > 1 ? "s" : ""}.
      </p>
      <section aria-label="Surveillants" className="flex flex-col gap-3">
        <h3 className="font-semibold">Surveillants ({s.surveillants.length} sur {s.requis} requis)</h3>
        {s.surveillants.length === 0 ? <p className="text-fg-muted">Aucun surveillant affecté.</p> : null}
        <ul className="flex flex-col gap-1">
          {s.surveillants.map((v) => (
            <li key={v.userId} className="flex flex-wrap items-center gap-2">
              <span>{v.nom}</span>
              {v.responsable ? <StatusBadge tone="info">Responsable de salle</StatusBadge> : null}
              {gestion ? <RetirerSurveillant planId={s.id} userId={v.userId} nom={v.nom} /> : null}
            </li>
          ))}
        </ul>
        {gestion ? <SurveillantForm planId={s.id} enseignants={enseignants.filter((e) => !s.surveillants.some((v) => v.userId === e.id))} /> : null}
      </section>
      <section aria-label="Plan de salle" className="flex flex-col gap-3">
        <h3 className="font-semibold">Plan de salle</h3>
        <Tableau label={`Tables de la salle ${s.salle.nom}`} columns={colonnes} rows={s.tables.map((t) => ({ ...t, id: t.id }))} emptyState={<EmptyState title="Plan de salle non généré" description="Utilisez « Générer le plan de salle » en haut de la page." headingLevel={3} />} />
      </section>
      <section aria-label="Procès-verbal" className="flex flex-col gap-3">
        <h3 className="font-semibold">Procès-verbal d’incidents</h3>
        {s.incidents.length === 0 ? <p className="text-fg-muted">Aucun incident signalé.</p> : null}
        <ul className="flex flex-col gap-2">
          {s.incidents.map((i) => (
            <li key={i.id} className="rounded-md border border-border p-3">
              <p className="font-medium">
                {libelleIncident(i.type)}
                {i.etudiant ? ` : ${i.etudiant}` : ""}
              </p>
              <p>{i.description}</p>
              <p className="text-sm text-fg-muted">
                {formaterDateHeure(i.quand)}, saisi par {i.auteur}
              </p>
            </li>
          ))}
        </ul>
        {peutTenir ? <IncidentForm planId={s.id} etudiants={s.tables.map((t) => ({ id: t.etudiantId, label: `${t.numero}. ${t.nom}` }))} /> : null}
      </section>
    </Card>
  );
}
