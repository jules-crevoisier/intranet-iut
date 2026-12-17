import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { EmptyState, PageHeader, StatusBadge } from "@/ui";
import { lireRegles, peutGererMatiere } from "@/features/scolarite/data";
import { LIBELLE_EVALUATION, formaterNombre } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { detailEvaluation } from "@/features/scolarite/queries";
import { SaisieNotes } from "@/features/scolarite/SaisieNotes";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, ChargementPage, Glossaire, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Saisie de notes – Scolarité" };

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
  const fi = [...fil("Évaluations et notes", "/scolarite/notes"), { label: "Saisie", href: `/scolarite/notes/${evaluationId}` }];
  if (!droits.peutConsulterNotes(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Saisie de notes" breadcrumbs={fi} />
        <AccesRefuse />
      </PageShell>
    );
  const data = await inTenant(ctx, async (tx) => {
    const ev = await detailEvaluation(tx, ctx, evaluationId);
    if (!ev) return null;
    const g = await peutGererMatiere(tx, ctx, ev.courseId, { gestion: droits.peutGererToutesMatieres(ctx.dbRole) });
    return { ev, g, regles: await lireRegles(tx, ctx.organizationId) };
  });
  if (!data)
    return (
      <PageShell>
        <PageHeader title="Saisie de notes" breadcrumbs={fi} />
        <EmptyState title="Évaluation introuvable" description="Cette évaluation n’existe pas ou n’appartient pas à votre établissement." />
      </PageShell>
    );
  const { ev, g, regles } = data;
  let lectureSeule: string | null = null;
  if (!droits.peutSaisirNotes(ctx.dbRole)) lectureSeule = "Votre profil consulte les notes : la saisie revient à l’équipe pédagogique et au secrétariat.";
  else if (regles.modes.notes === "connecte") lectureSeule = "Les notes de ce domaine sont gérées dans l’outil connecté (ScoDoc, Pégase ou Apogée) : la saisie est désactivée ici. Ouvrez l’outil source pour modifier une note.";
  else if (!g.ok) lectureSeule = "Vous n’intervenez pas dans cette matière : le tableau est en lecture seule.";
  const tt = ev.lignes.filter((l) => l.tiersTemps).length;
  return (
    <PageShell>
      <PageHeader
        title={`Saisie : ${ev.titre}`}
        description={`${ev.matiere}. ${LIBELLE_EVALUATION[ev.kind] ?? ev.kind}, barème ${ev.bareme}, coefficient ${formaterNombre(ev.poids, 1)}${ev.date ? `, le ${ev.date}` : ""}${ev.groupe ? `. Groupe ${ev.groupe}` : ""}.`}
        breadcrumbs={fi}
      />
      <SousNav role={ctx.dbRole} courant="/scolarite/notes" />
      {tt ? (
        <p role="note" className="rounded-md bg-accent-soft px-3 py-2 text-accent-soft-fg">
          {tt} étudiant{tt > 1 ? "s" : ""} bénéficie{tt > 1 ? "nt" : ""} d’un tiers-temps pour cette épreuve (le motif n’est pas communiqué).
        </p>
      ) : null}
      <SaisieNotes
        key={JSON.stringify([ev.publiee, ev.lignes])}
        evaluationId={ev.id}
        titre={ev.titre}
        bareme={ev.bareme}
        publiee={ev.publiee}
        lignes={ev.lignes}
        lectureSeule={lectureSeule}
        peutPublier={droits.peutPublierNotes(ctx.dbRole) || g.delegue}
      />
      <section aria-labelledby="hist" className="flex flex-col gap-3">
        <h2 id="hist" className="text-lg font-semibold">
          Historique des modifications
        </h2>
        <Tableau
          label="Historique des notes"
          columns={[
            { id: "q", header: "Date", isRowHeader: true, cell: (h) => h.quand },
            { id: "a", header: "Auteur", cell: (h) => h.auteur },
            { id: "x", header: "Action", cell: (h) => h.action },
            { id: "d", header: "Détail", cell: (h) => h.detail || "—" },
          ]}
          rows={ev.historique}
          emptyState={<p className="p-6 text-center text-fg-subtle">Aucune modification enregistrée.</p>}
        />
      </section>
      <StatusBadge tone="neutral">Chaque note a un historique : auteur, date, valeur avant et après, motif.</StatusBadge>
      <Glossaire />
    </PageShell>
  );
}
