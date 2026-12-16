import type { Metadata } from "next";
import { CalendarX2 } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { EmptyState, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import * as droits from "@/features/scolarite/permissions";
import { calendrierExamens, type EpreuveAffichee } from "@/features/scolarite/queries";
import { Tableau } from "@/features/scolarite/Tableau";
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
  const { lignes, conflits } = await inTenant(ctx, (tx) => calendrierExamens(tx, ctx, voirNoms));
  const colonnes: DataColumn<EpreuveAffichee>[] = [
    { id: "q", header: "Date", isRowHeader: true, cell: (e) => <span className="font-medium">{e.quand}</span> },
    { id: "t", header: "Épreuve", cell: (e) => <>{e.titre}<span className="block text-sm text-fg-subtle">{e.matiere}</span></> },
    { id: "g", header: "Groupes", cell: (e) => e.groupes },
    { id: "s", header: "Salle", cell: (e) => e.salle },
    { id: "d", header: "Durée", cell: (e) => e.duree },
    {
      id: "tt",
      header: "Tiers-temps",
      cell: (e) =>
        e.tiersTemps ? (
          <span className="flex flex-col items-start gap-1">
            <StatusBadge tone="info">{e.tiersTemps} étudiant{e.tiersTemps > 1 ? "s" : ""} en tiers-temps</StatusBadge>
            {e.tiersTempsNoms.length ? <span className="text-sm text-fg-muted">{e.tiersTempsNoms.join(", ")}</span> : null}
          </span>
        ) : (
          "Aucun"
        ),
    },
  ];
  return (
    <PageShell>
      <PageHeader title="Calendrier des évaluations et examens" description="Épreuves datées des 30 derniers jours et à venir, avec les aménagements pris en compte. Les motifs d’aménagement ne sont jamais affichés." breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/examens" />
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
      <p className="text-fg-muted">La planification des salles et des surveillants se fait dans l’emploi du temps et le module Salles ; la durée d’un tiers-temps est majorée d’un tiers.</p>
      <Glossaire />
    </PageShell>
  );
}
