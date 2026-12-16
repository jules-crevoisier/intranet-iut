import { DoorOpen, ListChecks, Search } from "lucide-react";
import { LinkButton } from "@/ui";

const liens = [
  { href: "/salles", libelle: "Parc de salles", icone: DoorOpen },
  { href: "/salles/libres", libelle: "Salles libres", icone: Search },
  { href: "/salles/reservations", libelle: "Réservations", icone: ListChecks },
] as const;

export function SallesNav({ courant }: { courant: (typeof liens)[number]["href"] }) {
  return (
    <nav aria-label="Sections du module Salles" className="flex flex-wrap gap-2">
      {liens.map((l) => (
        <LinkButton key={l.href} href={l.href} variant={l.href === courant ? "primary" : "secondary"} aria-current={l.href === courant ? "page" : undefined}>
          <l.icone aria-hidden className="size-4" />
          {l.libelle}
        </LinkButton>
      ))}
    </nav>
  );
}
