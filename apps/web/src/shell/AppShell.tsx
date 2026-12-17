import type { ReactNode } from "react";
import { getIdentitySafe } from "@/server/identity";
import { getEnabledModuleIdsSafe } from "@/server/modules";
import { EnabledModulesProvider, ModuleRouteGuard } from "./EnabledModules";
import { IdentityProvider } from "./Identity";
import { Topbar } from "./Topbar";

/** Coquille de l'application : lien d'évitement, navigation, barre supérieure, contenu. */
export function AppShell({ children }: { children: ReactNode }) {
  // Modules activés en base : la promesse part ici, chaque consommateur l'attend sous son propre Suspense.
  const enabledModules = getEnabledModuleIdsSafe();
  const identity = getIdentitySafe();
  return (
    <EnabledModulesProvider promise={enabledModules}>
      <IdentityProvider promise={identity}>
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-md focus:bg-accent focus:px-4 focus:py-3 focus:font-medium focus:text-accent-fg"
        >
          Aller au contenu
        </a>
        <div className="nx-shell relative isolate min-h-dvh">
          <div aria-hidden className="nx-backdrop print:hidden" />
          <div className="print:hidden">
            <Topbar />
          </div>
          <main id="contenu" tabIndex={-1} className="mx-auto w-full max-w-[90rem] px-4 py-8 outline-none md:px-6 print:max-w-none print:p-0">
            <ModuleRouteGuard>{children}</ModuleRouteGuard>
          </main>
        </div>
      </IdentityProvider>
    </EnabledModulesProvider>
  );
}
