"use client";

import { Lock } from "lucide-react";
import { usePathname } from "next/navigation";
import { createContext, Suspense, use, useContext, type ReactNode } from "react";
import { findModuleByPath, type ModuleId } from "@/modules/registry";
import { LinkButton } from "@/ui/Button";
import { EmptyState } from "@/ui/EmptyState";
import { PageHeader } from "@/ui/PageHeader";
import { Skeleton, SkeletonGroup } from "@/ui/Skeleton";

/** Promesse des modules activés en base pour le contexte courant ; `null` : base indisponible, registre statique seul. */
type EnabledPromise = Promise<ModuleId[] | null>;

const EnabledModulesContext = createContext<EnabledPromise | null>(null);

/** Distribue la promesse venue du serveur : chaque consommateur la lit sous son propre Suspense. */
export function EnabledModulesProvider({ promise, children }: { promise: EnabledPromise; children: ReactNode }) {
  return <EnabledModulesContext value={promise}>{children}</EnabledModulesContext>;
}

/** Modules activés en base (ou `null` si inconnu). Suspend jusqu'à la réponse : à appeler sous un Suspense. */
export function useEnabledModules(): readonly ModuleId[] | null {
  const promise = useContext(EnabledModulesContext);
  return promise ? use(promise) : null;
}

function Guard({ children }: { children: ReactNode }) {
  const enabled = useEnabledModules();
  const pathname = usePathname();
  const mod = findModuleByPath(pathname);
  if (enabled && mod && !enabled.includes(mod.id)) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader title={mod.label} breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: mod.label, href: mod.route }]} />
        <EmptyState
          icon={Lock}
          title="Ce module n’est pas activé pour votre établissement"
          description="Contactez l’administrateur de votre établissement pour l’activer."
          action={<LinkButton href="/">Retour à Ma journée</LinkButton>}
        />
      </div>
    );
  }
  return children;
}

/**
 * Garde de route : un module désactivé en base (héritage du nœud parent compris) affiche la page
 * « module désactivé » à la place de la page, quelle que soit la page qui l'appelle.
 */
export function ModuleRouteGuard({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <SkeletonGroup className="flex flex-col gap-6">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-48 w-full" />
        </SkeletonGroup>
      }
    >
      <Guard>{children}</Guard>
    </Suspense>
  );
}
