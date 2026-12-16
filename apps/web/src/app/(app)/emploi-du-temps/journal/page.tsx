import type { Metadata } from "next";
import { Suspense } from "react";
import { History } from "lucide-react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext } from "@/server/context";
import { EmptyState, PageHeader, Skeleton, SkeletonGroup } from "@/ui";
import { ChangeLogTable } from "@/features/emploi-du-temps/ChangeLogTable";
import { EdtNav } from "@/features/emploi-du-temps/EdtNav";
import { loadChangeLog, isManager } from "@/features/emploi-du-temps/queries";

export const metadata: Metadata = { title: "Journal des changements - Emploi du temps" };

async function Log() {
  const ctx = await getContext();
  const rows = await loadChangeLog(ctx);
  if (!rows.length) {
    return <EmptyState icon={History} title="Aucun changement publié" description="Les déplacements, changements de salle et annulations de séances publiées apparaîtront ici avec leur motif." />;
  }
  return <ChangeLogTable rows={rows} showAuthor={isManager(ctx)} />;
}

export default function Page() {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Journal des changements"
        description="Tout ce qui a changé dans l’emploi du temps publié : avant, après, motif et notification. Vous voyez les séances qui vous concernent."
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Emploi du temps", href: "/emploi-du-temps" }, { label: "Journal des changements", href: "/emploi-du-temps/journal" }]}
      />
      <EdtNav current="journal" />
      <Suspense fallback={<SkeletonGroup label="Chargement du journal"><Skeleton className="h-64 w-full" /></SkeletonGroup>}>
        <Log />
      </Suspense>
    </div>
  );
}
