"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/ui";

const items = [
  { href: "/previsionnel", label: "Maquette et pilotage", match: (p: string) => p === "/previsionnel" || p.startsWith("/previsionnel/matieres") },
  { href: "/previsionnel/qualite", label: "Contrôle qualité et verrouillage", match: (p: string) => p.startsWith("/previsionnel/qualite") },
  { href: "/previsionnel/services", label: "Services enseignants", match: (p: string) => p.startsWith("/previsionnel/services") },
  { href: "/previsionnel/contraintes", label: "Contraintes des enseignants", match: (p: string) => p.startsWith("/previsionnel/contraintes") },
];

/** Navigation interne du module : liens, pas onglets, la page courante est signalée par aria-current. */
export function PrevNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections du prévisionnel" className="-mx-1 overflow-x-auto px-1">
      <ul className="flex w-max gap-1 rounded-lg bg-surface-muted p-1">
        {items.map((i) => {
          const active = i.match(pathname);
          return (
            <li key={i.href}>
              <NextLink
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-md px-3.5 text-[0.9375rem] font-medium whitespace-nowrap md:min-h-8",
                  active ? "bg-surface text-fg shadow-[0_0_0_1px_var(--border)]" : "text-fg-muted hover:text-fg",
                )}
              >
                {i.label}
              </NextLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
