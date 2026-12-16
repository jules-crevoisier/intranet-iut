import { Lock } from "lucide-react";
import { getContext } from "@/server/context";
import { EmptyState, LinkButton, PageHeader } from "@/ui";
import { ImportForm } from "./ImportForm";

/** Import BookStack : réservé à l'administrateur de l'établissement (spec 03). */
export async function ImportPage() {
  const ctx = await getContext();
  const allowed = ctx.dbRole === "ADMIN";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Importer depuis BookStack"
        description="Étagère vers semestre, livre vers espace de cours, chapitre et page vers pages. Un aperçu est affiché avant tout enregistrement."
        breadcrumbs={[
          { label: "Cours", href: "/cours" },
          { label: "Importer depuis BookStack", href: "/cours/import" },
        ]}
      />
      {allowed ? (
        <ImportForm />
      ) : (
        <EmptyState
          icon={Lock}
          headingLevel={2}
          title="Import réservé à l’administrateur de l’établissement"
          description="Demandez à l’administrateur de réaliser l’import, ou créez les pages directement dans l’espace de cours."
          action={<LinkButton href="/cours">Retour aux cours</LinkButton>}
        />
      )}
    </div>
  );
}
