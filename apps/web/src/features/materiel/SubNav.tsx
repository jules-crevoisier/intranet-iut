"use client";

import { usePathname } from "next/navigation";
import { SectionNav } from "@/ui";

export interface SubNavLink {
  href: string;
  label: string;
  /** Actif seulement sur ce chemin exact. */
  exact?: boolean;
}

/** Navigation interne du module : l'entrée courante porte aria-current="page". */
export function SubNav({ links }: { links: SubNavLink[] }) {
  const path = usePathname();
  return (
    <SectionNav
      label="Sections du matériel"
      items={links.map((l) => ({ href: l.href, label: l.label, current: l.exact ? path === l.href : path === l.href || path.startsWith(`${l.href}/`) }))}
    />
  );
}
