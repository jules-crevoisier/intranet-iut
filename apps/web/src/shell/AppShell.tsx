import type { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { SidebarOffset } from "./SidebarOffset";
import { Topbar } from "./Topbar";

/** Coquille de l'application : lien d'évitement, navigation, barre supérieure, contenu. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-md focus:bg-accent focus:px-4 focus:py-3 focus:font-medium focus:text-accent-fg"
      >
        Aller au contenu
      </a>
      <Sidebar />
      <SidebarOffset>
        <Topbar />
        <main id="contenu" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 py-8 outline-none md:px-8 md:py-10">
          {children}
        </main>
      </SidebarOffset>
    </>
  );
}
