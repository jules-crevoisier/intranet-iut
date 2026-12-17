import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState, PageHeader } from "@/ui";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { organisationExamen } from "@/features/scolarite/examen-queries";
import { libelleIncident } from "@/features/scolarite/examen-salle";
import { ImprimerBouton } from "@/features/scolarite/ExamenForms";
import { formaterDate, formaterDateHeure, formaterHeure } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { AccesRefuse, ChargementPage, PageShell, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Feuille d’émargement – Scolarité" };

export default function Page({ params }: { params: Promise<{ evaluationId: string; planId: string }> }) {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu params={params} />
    </Suspense>
  );
}

async function Contenu({ params }: { params: Promise<{ evaluationId: string; planId: string }> }) {
  const { evaluationId, planId } = await params;
  const ctx = await getContext();
  const fi = [...fil("Calendrier des examens", "/scolarite/examens"), { label: "Organisation", href: `/scolarite/examens/${evaluationId}` }, { label: "Feuille d’émargement", href: `/scolarite/examens/${evaluationId}/imprimer/${planId}` }];
  const org = await inTenant(ctx, (tx) => organisationExamen(tx, ctx, evaluationId));
  const s = org?.salles.find((x) => x.id === planId);
  if (!org || !s)
    return (
      <PageShell>
        <PageHeader title="Feuille d’émargement" breadcrumbs={fi} />
        <EmptyState title="Salle introuvable" description="Cette salle n’existe pas pour cette épreuve." />
      </PageShell>
    );
  if (!droits.estGestion(ctx.dbRole) && !s.surveillants.some((v) => v.userId === ctx.userId))
    return (
      <PageShell>
        <PageHeader title="Feuille d’émargement" breadcrumbs={fi} />
        <AccesRefuse detail="Seuls la gestion et les surveillants de la salle peuvent imprimer cette feuille." />
      </PageShell>
    );
  return (
    <PageShell>
      <div className="print:hidden">
        <PageHeader title="Feuille d’émargement et procès-verbal" breadcrumbs={fi} actions={<ImprimerBouton />} />
      </div>
      <article className="flex flex-col gap-6 rounded-lg border border-border bg-surface p-6 print:border-0 print:p-0">
        <header className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold">{org.ev.titre}</h2>
          <p>
            {org.ev.matiere}. Salle {s.salle.nom}, le {formaterDate(s.debut)} de {formaterHeure(s.debut)} à {formaterHeure(new Date(s.debut.getTime() + s.duree * 60_000))} (durée normale {s.duree} minutes).
          </p>
          <p>
            Surveillants : {s.surveillants.map((v) => `${v.nom}${v.responsable ? " (responsable)" : ""}`).join(", ") || "à affecter"}.
          </p>
        </header>
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Liste des étudiants par numéro de table</caption>
          <thead>
            <tr className="border-b-2 border-fg">
              <th scope="col" className="p-2">Table</th>
              <th scope="col" className="p-2">Nom et prénom</th>
              <th scope="col" className="p-2">N° étudiant</th>
              <th scope="col" className="p-2">Durée</th>
              <th scope="col" className="p-2">Signature</th>
            </tr>
          </thead>
          <tbody>
            {s.tables.map((t) => (
              <tr key={t.id} className="border-b border-border">
                <th scope="row" className="p-2 tabular-nums">{t.numero}</th>
                <td className="p-2">
                  {t.nom}
                  {t.adapte ? <span className="block text-sm">Place adaptée</span> : null}
                </td>
                <td className="p-2">{t.numeroEtudiant}</td>
                <td className="p-2">{t.duree} min</td>
                <td className="h-12 min-w-40 p-2">{t.signeLe ? `Émargé à ${formaterHeure(t.signeLe)}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <section aria-labelledby="pv" className="flex flex-col gap-3">
          <h3 id="pv" className="text-lg font-semibold">Procès-verbal d’incidents</h3>
          {s.incidents.length === 0 ? <p>Aucun incident signalé.</p> : null}
          <ul className="flex flex-col gap-2">
            {s.incidents.map((i) => (
              <li key={i.id}>
                <strong>{formaterDateHeure(i.quand)}</strong> : {libelleIncident(i.type)}
                {i.etudiant ? `, ${i.etudiant}` : ""}. {i.description} (saisi par {i.auteur})
              </li>
            ))}
          </ul>
          <p className="pt-6">Signature du responsable de salle : ______________________________</p>
        </section>
      </article>
    </PageShell>
  );
}
