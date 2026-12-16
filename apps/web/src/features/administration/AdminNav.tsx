"use client";

import { usePathname } from "next/navigation";
import { useRole } from "@/lib/session";
import { SectionNav } from "@/ui";
import { peutAcceder, type SectionAdmin } from "./droits";

const sections: { id: SectionAdmin; href: string; libelle: string }[] = [
  { id: "tableau", href: "/administration", libelle: "Tableau de bord" },
  { id: "organisation", href: "/administration/organisation", libelle: "Établissement et modules" },
  { id: "parametres", href: "/administration/parametres", libelle: "Paramètres" },
  { id: "annees", href: "/administration/annees", libelle: "Années et périodes" },
  { id: "calendrier", href: "/administration/calendrier", libelle: "Calendrier" },
  { id: "groupes", href: "/administration/groupes", libelle: "Groupes" },
  { id: "salles", href: "/administration/salles", libelle: "Salles" },
  { id: "annonces", href: "/administration/annonces", libelle: "Annonces" },
  { id: "liens", href: "/administration/liens", libelle: "Liens rapides" },
  { id: "personnes", href: "/administration/personnes", libelle: "Annuaire des personnes" },
  { id: "audit", href: "/administration/audit", libelle: "Journal d’audit" },
  { id: "integrations", href: "/administration/integrations", libelle: "Intégrations" },
];

export function AdminNav() {
  const chemin = usePathname();
  const role = useRole();
  return (
    <SectionNav
      label="Sections de l’administration"
      items={sections
        .filter((s) => peutAcceder(role, s.id))
        .map((s) => ({ href: s.href, label: s.libelle, current: s.href === "/administration" ? chemin === s.href : chemin.startsWith(s.href) }))}
    />
  );
}
