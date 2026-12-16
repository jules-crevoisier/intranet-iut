"use client";

import { usePathname } from "next/navigation";
import { useRole } from "@/lib/session";
import { Link, cn } from "@/ui";
import { peutAcceder, type SectionAdmin } from "./droits";

const sections: { id: SectionAdmin; href: string; libelle: string }[] = [
  { id: "tableau", href: "/administration", libelle: "Tableau de bord" },
  { id: "organisation", href: "/administration/organisation", libelle: "Établissement et modules" },
  { id: "parametres", href: "/administration/parametres", libelle: "Paramètres" },
  { id: "annees", href: "/administration/annees", libelle: "Années et périodes" },
  { id: "calendrier", href: "/administration/calendrier", libelle: "Calendrier" },
  { id: "groupes", href: "/administration/groupes", libelle: "Groupes" },
  { id: "salles", href: "/administration/salles", libelle: "Salles" },
  { id: "personnes", href: "/administration/personnes", libelle: "Annuaire des personnes" },
  { id: "audit", href: "/administration/audit", libelle: "Journal d’audit" },
  { id: "integrations", href: "/administration/integrations", libelle: "Intégrations" },
];

export function AdminNav() {
  const chemin = usePathname();
  const role = useRole();
  return (
    <nav aria-label="Sections de l’administration">
      <ul className="relative flex gap-1 overflow-x-auto lg:flex-col">
        {sections
          .filter((s) => peutAcceder(role, s.id))
          .map((s) => {
            const courant = s.href === "/administration" ? chemin === s.href : chemin.startsWith(s.href);
            return (
              <li key={s.id} className="shrink-0">
                <Link
                  href={s.href}
                  variant="quiet"
                  aria-current={courant ? "page" : undefined}
                  className={cn("flex min-h-11 items-center rounded-md px-3 whitespace-nowrap md:min-h-9", courant ? "bg-accent-soft font-medium text-accent-soft-fg" : "text-fg-muted hover:text-fg")}
                >
                  {s.libelle}
                </Link>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
