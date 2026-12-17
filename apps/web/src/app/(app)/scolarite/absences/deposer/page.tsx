import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { PageHeader } from "@/ui";
import { DepotJustificatifForm } from "@/features/scolarite/DepotJustificatifForm";
import { lireRegles } from "@/features/scolarite/data";
import * as droits from "@/features/scolarite/permissions";
import { absencesEtudiant } from "@/features/scolarite/queries";
import { AccesRefuse, ChargementPage, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Déposer un justificatif – Scolarité" };

export default function Page({ searchParams }: { searchParams: Promise<{ absence?: string }> }) {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenu({ searchParams }: { searchParams: Promise<{ absence?: string }> }) {
  const { absence } = await searchParams;
  const ctx = await getContext();
  const fi = [...fil("Mes absences", "/scolarite/absences"), { label: "Déposer un justificatif", href: "/scolarite/absences/deposer" }];
  if (!droits.estEtudiant(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Déposer un justificatif" breadcrumbs={fi} />
        <AccesRefuse detail="Seul un étudiant dépose un justificatif depuis son espace." />
      </PageShell>
    );
  const { regles, lignes } = await inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    return { regles, lignes: (await absencesEtudiant(tx, ctx, ctx.userId, regles)).lignes };
  });
  const choix = lignes
    .filter((l) => l.deposable)
    .map((l) => ({ id: l.id, libelle: `${l.date}, ${l.horaire} : ${l.matiere}${l.type === "RETARD" ? ` (retard de ${l.minutes} min)` : ""}`, enRetard: l.limiteDepassee }));
  return (
    <PageShell>
      <PageHeader title="Déposer un justificatif" description={`Choisissez les absences concernées, le motif et joignez une pièce si le motif l’exige. Délai de dépôt : ${regles.absences.delaiDepotJours} jours après l’absence.`} breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/absences" />
      <p className="max-w-2xl text-fg-muted">
        Protection de vos données : le secrétariat est seul à voir la pièce. Une fois la décision rendue, la pièce est supprimée après {regles.absences.conservationPieceJours} jours ; seule la décision (justifiée ou non) est conservée. Vous pouvez la supprimer vous-même plus tôt.
      </p>
      <DepotJustificatifForm absences={choix} motifs={regles.motifsJustificatif} delaiJours={regles.absences.delaiDepotJours} preselection={absence ? [absence] : []} />
    </PageShell>
  );
}
