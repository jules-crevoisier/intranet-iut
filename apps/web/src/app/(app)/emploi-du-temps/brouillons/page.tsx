import type { Metadata } from "next";
import { Lock, FileStack } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext } from "@/server/context";
import { Card, EmptyState, PageHeader, Skeleton, SkeletonGroup } from "@/ui";
import { DraftsTable } from "@/features/emploi-du-temps/DraftsTable";
import { EdtNav } from "@/features/emploi-du-temps/EdtNav";
import { GenerationForm } from "@/features/emploi-du-temps/GenerationForm";
import { canGenerate, canReadDrafts, loadDrafts, loadGenerationScopes } from "@/features/emploi-du-temps/queries";
import { solver } from "@/features/emploi-du-temps/solver-client";

export const metadata: Metadata = { title: "Brouillons et génération - Emploi du temps" };

async function Content() {
  const ctx = await getContext();
  if (!canReadDrafts(ctx)) {
    return <EmptyState icon={Lock} title="Brouillons non accessibles avec votre rôle" description="La relecture des brouillons est réservée au responsable de l’emploi du temps, au chef de département, au responsable de formation et à la direction." />;
  }
  const generate = canGenerate(ctx);
  const [drafts, scopes, health] = await Promise.all([loadDrafts(ctx), generate ? loadGenerationScopes(ctx) : Promise.resolve([]), generate ? solver.health() : Promise.resolve(null)]);
  return (
    <div className="flex flex-col gap-8">
      {generate && health ? (
      <section aria-labelledby="gen-titre" className="flex flex-col gap-3">
        <h2 id="gen-titre" className="text-xl font-semibold">Lancer une génération</h2>
        <Card>
          {!health.ok ? <p role="status" className="font-medium text-warning-fg">{health.message}</p> : <p className="text-fg-muted">Service de calcul disponible (version {health.data.version}).</p>}
          {scopes.length ? (
            <GenerationForm scopes={scopes.map((s) => ({ id: s.id, label: s.label }))} serviceReady={health.ok} />
          ) : (
            <p>Aucun semestre de l’année en cours n’est défini : renseignez le calendrier dans le référentiel avant de générer.</p>
          )}
        </Card>
      </section>
      ) : null}
      <section aria-labelledby="br-titre" className="flex flex-col gap-3">
        <h2 id="br-titre" className="text-xl font-semibold">Brouillons</h2>
        {drafts.length === 0 ? (
          <EmptyState icon={FileStack} headingLevel={3} title="Aucun brouillon" description="Lancez une première génération ci-dessus : son résultat apparaîtra ici avec son rapport de vérification." />
        ) : (
          <>
            {drafts.length === 1 ? <p className="text-fg-muted">Un seul brouillon existe : il n’y a rien à comparer pour l’instant.</p> : null}
            <DraftsTable drafts={drafts} />
          </>
        )}
      </section>
    </div>
  );
}

export default function Page() {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Brouillons et génération"
        description="Générez un emploi du temps, vérifiez-le, comparez les brouillons puis publiez le meilleur. Un brouillon ne touche jamais le planning en service."
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Emploi du temps", href: "/emploi-du-temps" }, { label: "Brouillons", href: "/emploi-du-temps/brouillons" }]}
      />
      <EdtNav current="brouillons" />
      <Suspense fallback={<SkeletonGroup label="Chargement des brouillons"><Skeleton className="h-64 w-full" /></SkeletonGroup>}>
        <Content />
      </Suspense>
    </div>
  );
}
