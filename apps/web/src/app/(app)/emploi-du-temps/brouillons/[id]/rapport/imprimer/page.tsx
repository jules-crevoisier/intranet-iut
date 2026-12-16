import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext } from "@/server/context";
import { EmptyState, PageHeader } from "@/ui";
import { formatInstant } from "@/features/emploi-du-temps/dates";
import { ImprimerRapport } from "@/features/emploi-du-temps/ImprimerRapport";
import { canReadDrafts, loadDraft } from "@/features/emploi-du-temps/queries";
import { ReportView } from "@/features/emploi-du-temps/ReportView";

export const metadata: Metadata = { title: "Rapport de vérification (PDF)" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  assertModuleEnabled("emploi-du-temps");
  return (
    <Suspense fallback={null}>
      <Contenu params={params} />
    </Suspense>
  );
}

async function Contenu({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, ctx] = await Promise.all([params, getContext()]);
  if (!canReadDrafts(ctx)) return <EmptyState title="Rapport réservé" description="Seuls les rôles qui relisent les brouillons peuvent imprimer ce rapport." />;
  const draft = await loadDraft(ctx, id);
  if (!draft) notFound();
  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <PageHeader
          title={`Rapport de vérification, version ${draft.version}`}
          description="Ouvrez l’impression puis choisissez « Enregistrer au format PDF » comme imprimante."
          breadcrumbs={[{ label: "Emploi du temps", href: "/emploi-du-temps" }, { label: "Brouillons", href: "/emploi-du-temps/brouillons" }, { label: `Version ${draft.version}`, href: `/emploi-du-temps/brouillons/${id}` }, { label: "Rapport PDF", href: `/emploi-du-temps/brouillons/${id}/rapport/imprimer` }]}
          actions={<ImprimerRapport />}
        />
      </div>
      <header className="hidden print:block">
        <h1 className="text-2xl font-bold">Rapport de vérification de l’emploi du temps, version {draft.version}</h1>
        <p>Édité le {formatInstant(new Date())}.</p>
      </header>
      <ReportView draft={draft} />
    </div>
  );
}
