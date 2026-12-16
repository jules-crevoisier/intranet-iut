import type { Metadata } from "next";
import { CalendarX2 } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, Link, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import * as droits from "@/features/scolarite/permissions";
import { calendrierExamens, type EpreuveAffichee } from "@/features/scolarite/queries";
import { Tableau } from "@/features/scolarite/Tableau";
import { mesConvocations, mesSurveillances } from "@/features/scolarite/examen-queries";
import { formaterDateHeure } from "@/features/scolarite/libelles";
import { ChargementPage, Glossaire, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Calendrier des examens – Scolarité" };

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
  const fi = fil("Calendrier des examens", "/scolarite/examens");
  const voirNoms = droits.estGestion(ctx.dbRole);
  const { lignes, conflits, convocations, surveillances } = await inTenant(ctx, async (tx) => ({
    ...(await calendrierExamens(tx, ctx, voirNoms)),
    convocations: droits.estEtudiant(ctx.dbRole) ? await mesConvocations(tx, ctx) : [],
    surveillances: droits.estEtudiant(ctx.dbRole) ? [] : await mesSurveillances(tx, ctx),
  }));
  const colonnes: DataColumn<EpreuveAffichee>[] = [
    { id: "q", header: "Date", isRowHeader: true, cell: (e) => <span className="font-medium">{e.quand}</span> },
    {
      id: "t",
      header: "Épreuve",
      cell: (e) => (
        <>
          {e.seanceId ? <Link href={`/cours/seance/${e.seanceId}`}>{e.titre}</Link> : e.titre}
          <span className="block text-sm text-fg-subtle">
            <Link href={`/previsionnel/matieres/${e.matiereId}`}>{e.matiere}</Link>
          </span>
        </>
      ),
    },
    { id: "g", header: "Groupes", cell: (e) => e.groupes },
    ...(voirNoms
      ? [{ id: "o", header: "Organisation", cell: (e: EpreuveAffichee) => (e.source === "EVALUATION" ? <Link href={`/scolarite/examens/${e.id.slice(2)}`}>Salles et surveillants</Link> : "Séance de cours") } satisfies DataColumn<EpreuveAffichee>]
      : []),
    { id: "s", header: "Salle", cell: (e) => (e.salleId ? <Link href={`/salles/${e.salleId}`}>{e.salle}</Link> : e.salle) },
    { id: "d", header: "Durée", cell: (e) => e.duree },
    {
      id: "tt",
      header: "Aménagements",
      cell: (e) =>
        e.amenagements.length ? (
          <ul className="flex flex-col gap-1.5">
            {e.amenagements.map((a) => (
              <li key={a.kind} className="flex flex-col items-start gap-0.5">
                <StatusBadge tone="info">
                  {a.libelle} : {a.nombre} étudiant{a.nombre > 1 ? "s" : ""}
                </StatusBadge>
                {a.noms.length ? <span className="text-sm text-fg-muted">{a.noms.join(", ")}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          "Aucun"
        ),
    },
  ];
  return (
    <PageShell>
      <PageHeader title="Calendrier des évaluations et examens" description="Épreuves datées des 30 derniers jours et à venir, avec les aménagements pris en compte. Les motifs d’aménagement ne sont jamais affichés." breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/examens" />
      {convocations.length ? (
        <Card title="Mes convocations" headingLevel={2}>
          <ul className="flex flex-col gap-3">
            {convocations.map((c) => (
              <li key={`${c.evaluationId}-${c.table}`} className="flex flex-col gap-0.5">
                <span className="font-semibold">{c.titre}</span>
                <span>
                  {formaterDateHeure(c.debut)}, salle {c.salle}, table {c.table}. Durée : {c.duree} minutes.
                </span>
                <span className="text-sm text-fg-muted">{c.matiere}{c.adapte ? ". Place adaptée à votre aménagement." : ""}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {surveillances.length ? (
        <Card title="Mes surveillances" headingLevel={2}>
          <ul className="flex flex-col gap-3">
            {surveillances.map((c) => (
              <li key={`${c.evaluationId}-${c.salle}`} className="flex flex-col gap-0.5">
                <span className="font-semibold">
                  <Link href={`/scolarite/examens/${c.evaluationId}`}>{c.titre}</Link>
                </span>
                <span>
                  {formaterDateHeure(c.debut)}, salle {c.salle}, {c.etudiants} étudiant{c.etudiants > 1 ? "s" : ""}{c.responsable ? ", vous êtes responsable de salle" : ""}.
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {conflits.length ? (
        <div role="alert" className="flex flex-col gap-1 rounded-md bg-danger-soft px-3 py-2 text-danger-fg">
          <p className="font-medium">Conflit de calendrier : deux épreuves le même jour pour un même public.</p>
          <ul className="list-disc pl-5">
            {conflits.map((c) => (
              <li key={`${c.date}-${c.epreuves.join("")}`}>
                {c.date} : « {c.epreuves[0]} » et « {c.epreuves[1]} »
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-fg-muted">Aucun conflit détecté entre les épreuves listées.</p>
      )}
      <Tableau label="Épreuves" columns={colonnes} rows={lignes} emptyState={<EmptyState icon={CalendarX2} title="Aucune épreuve planifiée" description="Les évaluations datées et les séances d’évaluation apparaîtront ici." headingLevel={2} />} />
      <p className="text-fg-muted">Les salles, les tables et les surveillants d’une évaluation se règlent depuis « Salles et surveillants » ; la durée d’un tiers-temps est majorée selon le ratio de l’aménagement (un tiers par défaut).</p>
      <Glossaire />
    </PageShell>
  );
}
