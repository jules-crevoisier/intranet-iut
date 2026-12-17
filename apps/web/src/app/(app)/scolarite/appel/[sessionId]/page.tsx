import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { EmptyState, Link, PageHeader, StatusBadge } from "@/ui";
import { appelModifiable } from "@/features/scolarite/absences";
import { AppelForm } from "@/features/scolarite/AppelForm";
import { lireRegles } from "@/features/scolarite/data";
import * as droits from "@/features/scolarite/permissions";
import { detailAppel } from "@/features/scolarite/queries";
import { AccesRefuse, ChargementPage, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Appel d’une séance – Scolarité" };

export default function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu params={params} />
    </Suspense>
  );
}

async function Contenu({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const ctx = await getContext();
  const fi = [...fil("Appel", "/scolarite/appel"), { label: "Séance", href: `/scolarite/appel/${sessionId}` }];
  if (!droits.peutFaireAppel(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Appel d’une séance" breadcrumbs={fi} />
        <AccesRefuse />
      </PageShell>
    );
  const secretariat = droits.estSecretariat(ctx.dbRole);
  const { seance, regles } = await inTenant(ctx, async (tx) => ({ seance: await detailAppel(tx, ctx, sessionId), regles: await lireRegles(tx, ctx.organizationId) }));
  if (!seance)
    return (
      <PageShell>
        <PageHeader title="Appel d’une séance" breadcrumbs={fi} />
        <EmptyState title="Séance introuvable" description="Cette séance n’existe pas ou n’appartient pas à votre établissement." />
      </PageShell>
    );
  let verrouille: string | null = null;
  if (seance.annulee) verrouille = "Cette séance est annulée : aucun appel possible.";
  else if (seance.brouillon) verrouille = "Cette séance n’est pas encore publiée : l’appel n’est pas ouvert.";
  else if (regles.modes.absences === "connecte") verrouille = "Les absences sont gérées dans l’outil connecté : la saisie est désactivée ici. Consultez l’outil source.";
  else if (!secretariat && !seance.enseignantIds.includes(ctx.userId)) verrouille = "Vous n’êtes pas affecté à cette séance : l’appel est en lecture seule (sauf remplaçant déclaré).";
  else if (!appelModifiable(seance.closLe, new Date(), secretariat)) verrouille = "L’appel est clos depuis plus de 48 h : seul le secrétariat peut le corriger.";
  return (
    <PageShell>
      <PageHeader title={`Appel : ${seance.titre}`} description={`${seance.quand}${seance.salle ? `, ${/^salle\b/i.test(seance.salle) ? seance.salle : `salle ${seance.salle}`}` : ""}. Groupes : ${seance.groupes.join(", ") || "aucun"}.`} breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/appel" />
      <ul className="flex flex-wrap gap-x-5 gap-y-1">
        <li>
          <Link href={`/cours/seance/${seance.id}`}>Ouvrir la séance dans Cours</Link>
        </li>
        <li>
          <Link href={`/previsionnel/matieres/${seance.courseId}`}>Voir la matière dans le prévisionnel</Link>
        </li>
        {seance.salleId ? (
          <li>
            <Link href={`/salles/${seance.salleId}`}>Voir la salle {(seance.salle ?? "").replace(/^salle\s+/i, "")}</Link>
          </li>
        ) : null}
      </ul>
      {seance.closLeTexte ? <p><StatusBadge tone="success">Appel clos le {seance.closLeTexte}</StatusBadge></p> : null}
      <AppelForm sessionId={seance.id} etudiants={seance.etudiants} dureeMin={seance.dureeMin} verrouille={verrouille} deja={!!seance.closLe} />
    </PageShell>
  );
}
