"use client";

import { usePathname } from "next/navigation";
import { SectionNav } from "@/ui";

const items = [
  { href: "/previsionnel", label: "Maquette et pilotage", match: (p: string) => p === "/previsionnel" || p.startsWith("/previsionnel/matieres") },
  { href: "/previsionnel/qualite", label: "Contrôle qualité et verrouillage", match: (p: string) => p.startsWith("/previsionnel/qualite") },
  { href: "/previsionnel/services", label: "Services enseignants", match: (p: string) => p.startsWith("/previsionnel/services") },
  { href: "/previsionnel/contraintes", label: "Contraintes des enseignants", match: (p: string) => p.startsWith("/previsionnel/contraintes") },
];

/** Navigation interne du module : liens, pas onglets, la page courante est signalée par aria-current. */
export function PrevNav() {
  const pathname = usePathname();
  return <SectionNav label="Sections du prévisionnel" items={items.map((i) => ({ href: i.href, label: i.label, current: i.match(pathname) }))} />;
}
