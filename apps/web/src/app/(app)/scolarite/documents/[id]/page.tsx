import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { PageHeader, StatusBadge } from "@/ui";
import { libelleDocument, lireContenu } from "@/features/scolarite/documents";
import { ImprimerDocument } from "@/features/scolarite/ImprimerDocument";
import { LIBELLE_UE, formaterDateHeure, formaterNombre } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, ChargementPage, PageShell, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Document officiel – Scolarité" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu params={params} />
    </Suspense>
  );
}

async function Contenu({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, ctx] = await Promise.all([params, getContext()]);
  const fi = fil("Documents officiels", "/scolarite/documents");
  if (!droits.estEtudiant(ctx.dbRole) && !droits.estSecretariat(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Document officiel" breadcrumbs={fi} />
        <AccesRefuse />
      </PageShell>
    );
  const doc = await inTenant(ctx, (tx) =>
    tx.officialDocument.findFirst({ where: { id, organizationId: ctx.organizationId, ...(droits.estEtudiant(ctx.dbRole) ? { studentId: ctx.userId } : {}) } }),
  );
  const contenu = doc ? lireContenu(doc.snapshot) : null;
  if (!doc || !contenu) notFound();
  const titre = libelleDocument(doc.kind);
  return (
    <PageShell>
      <div className="print:hidden">
        <PageHeader title={`${titre} n° ${doc.reference}`} breadcrumbs={[...fi, { label: doc.reference, href: `/scolarite/documents/${doc.id}` }]} actions={<ImprimerDocument />} />
      </div>
      <article aria-labelledby="titre-doc" className="mx-auto flex w-full max-w-3xl flex-col gap-5 rounded-lg border border-border bg-surface p-6 md:p-10 print:max-w-none print:border-0 print:p-0">
        {doc.revokedAt ? (
          <p role="alert" className="rounded-md border border-danger-fg px-4 py-3 font-semibold text-danger-fg">
            Document révoqué le {formaterDateHeure(doc.revokedAt)}. Motif : {doc.revokedReason}. Il n’est plus valable.
          </p>
        ) : null}
        <header className="flex flex-col gap-1">
          <h1 id="titre-doc" className="text-3xl font-bold">
            {titre}
          </h1>
          <p className="text-fg-muted">
            Numéro {doc.reference}, établi le {formaterDateHeure(doc.issuedAt)}.
          </p>
        </header>
        {contenu.type === "ATTESTATION_SCOLARITE" ? (
          <p className="text-lg leading-relaxed">
            Le secrétariat pédagogique atteste que <strong>{contenu.etudiant}</strong> est inscrit·e en <strong>{contenu.formation}</strong> au titre de l’année universitaire <strong>{contenu.anneeUniversitaire}</strong> (régime : {contenu.regime === "ALTERNANCE" ? "alternance" : "formation initiale"}).
          </p>
        ) : (
          <>
            <p className="text-lg">
              <strong>{contenu.etudiant}</strong>, {contenu.formation}, année universitaire {contenu.anneeUniversitaire}, semestre {contenu.semestre}.
            </p>
            {contenu.provisoire ? <StatusBadge tone="warning">Relevé provisoire : le jury n’a pas publié ses résultats ou des notes manquent</StatusBadge> : null}
            <Tableau
              label={`Relevé de notes du semestre ${contenu.semestre}`}
              columns={[
                { id: "ue", header: "UE", isRowHeader: true, cell: (l) => l.ue },
                { id: "m", header: "Moyenne sur 20", align: "end", cell: (l) => `${formaterNombre(l.moyenne)}${l.provisoire ? " (provisoire)" : ""}` },
                { id: "c", header: "Crédits", align: "end", cell: (l) => formaterNombre(l.credits, 0) },
                { id: "e", header: "État", cell: (l) => LIBELLE_UE[l.etat] ?? l.etat },
              ]}
              rows={contenu.lignes.map((l, i) => ({ ...l, id: String(i) }))}
            />
            <p>
              Moyenne du semestre : <strong className="tabular-nums">{contenu.moyenne === null ? "indisponible" : `${formaterNombre(contenu.moyenne)} sur 20`}</strong>. Crédits acquis : {formaterNombre(contenu.creditsAcquis, 0)}.
              {contenu.decision ? ` Décision du jury : ${contenu.decision}.` : ""}
            </p>
          </>
        )}
        <p className="text-sm text-fg-muted">Ce document a été généré par Nexus. Son numéro permet au secrétariat d’en vérifier la validité.</p>
      </article>
    </PageShell>
  );
}
