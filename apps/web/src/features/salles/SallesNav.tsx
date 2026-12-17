import { DoorOpen, ListChecks, Search } from "lucide-react";
import { SectionNav } from "@/ui";

const liens = [
  { href: "/salles/libres", libelle: "Trouver une salle", icone: Search },
  { href: "/salles/reservations", libelle: "Réservations", icone: ListChecks },
  { href: "/salles", libelle: "Parc de salles", icone: DoorOpen },
] as const;

export function SallesNav({ courant }: { courant: (typeof liens)[number]["href"] }) {
  return <SectionNav label="Sections du module Salles" items={liens.map((l) => ({ href: l.href, label: l.libelle, icon: l.icone, current: l.href === courant }))} />;
}
