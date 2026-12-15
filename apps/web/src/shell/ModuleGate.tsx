"use client";

import { Inbox, Lock } from "lucide-react";
import { LinkButton } from "@/ui/Button";
import { EmptyState } from "@/ui/EmptyState";
import { PageHeader } from "@/ui/PageHeader";
import { useRole } from "@/lib/session";
import { getModule, roleLabels, type ModuleId } from "@/modules/registry";

/**
 * Contenu par défaut d'une page de module : en-tête et état vide.
 * Les agents qui remplissent un module remplacent `<ModuleGate>` par leur page.
 */
export function ModuleGate({ id }: { id: ModuleId }) {
  const role = useRole();
  const mod = getModule(id);

  if (!mod.roles.includes(role)) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader title={mod.label} breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: mod.label, href: mod.route }]} />
        <EmptyState
          icon={Lock}
          title="Ce module n’est pas disponible pour votre rôle"
          description={`Le rôle « ${roleLabels[role]} » n’y a pas accès. Changez de rôle de démonstration ou retournez à votre journée.`}
          action={<LinkButton href="/">Retour à Ma journée</LinkButton>}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={mod.label} description={mod.description} breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: mod.label, href: mod.route }]} />
      <EmptyState icon={Inbox} title={mod.empty.title} description={mod.empty.description} />
    </div>
  );
}
