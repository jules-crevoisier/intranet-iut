import type { Metadata } from "next";
import { CalendarCheck } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { EmptyState, LinkButton, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import * as droits from "@/features/scolarite/permissions";
import { seancesAppel, type SeanceAppel } from "@/features/scolarite/queries";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, ChargementPage, Glossaire, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Appel – Scolarité" };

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
  const fi = fil("Appel", "/scolarite/appel");
  if (!droits.peutFaireAppel(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Appel" breadcrumbs={fi} />
        <AccesRefuse />
      </PageShell>
    );
  const secretariat = droits.estSecretariat(ctx.dbRole);
  const seances = await inTenant(ctx, (tx) => seancesAppel(tx, ctx, secretariat));
  const colonnes: DataColumn<SeanceAppel>[] = [
    { id: "quand", header: "Séance", isRowHeader: true, cell: (s) => <><span className="font-medium">{s.titre}</span><span className="block text-sm text-fg-subtle">{s.quand}</span></> },
    { id: "groupes", header: "Groupes", cell: (s) => s.groupes },
    { id: "etat", header: "Appel", cell: (s) => (s.annulee ? <StatusBadge tone="neutral">Séance annulée</StatusBadge> : s.clos ? <StatusBadge tone="success">Appel clos</StatusBadge> : <StatusBadge tone="warning">À faire</StatusBadge>) },
    {
      id: "action",
      header: "Action",
      cell: (s) =>
        s.annulee ? null : (
          <LinkButton href={`/scolarite/appel/${s.id}`} variant={s.clos ? "secondary" : "primary"}>
            {s.clos ? "Consulter ou corriger" : "Faire l’appel"}
            <span className="sr-only"> : {s.titre}, {s.quand}</span>
          </LinkButton>
        ),
    },
  ];
  return (
    <PageShell>
      <PageHeader
        title="Faire l’appel"
        description={secretariat ? "Séances du département : le secrétariat peut corriger un appel à tout moment." : "Vos séances récentes. Un appel clos reste modifiable pendant 48 h."}
        breadcrumbs={fi}
      />
      <SousNav role={ctx.dbRole} courant="/scolarite/appel" />
      <Tableau
        label="Séances à appeler"
        columns={colonnes}
        rows={seances}
        emptyState={<EmptyState icon={CalendarCheck} title="Aucune séance à appeler" description="Les séances publiées dont vous êtes l’intervenant apparaissent ici." headingLevel={2} />}
      />
      <Glossaire />
    </PageShell>
  );
}
