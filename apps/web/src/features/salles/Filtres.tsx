import { Search } from "lucide-react";
import { Button, Checkbox, Select, TextField } from "@/ui";
import { libelleEquipement, libellesType } from "./libelles";

const tous = { id: "tous", label: "Tous" };

export function optionsType() {
  return [tous, ...Object.entries(libellesType).map(([id, label]) => ({ id, label }))];
}

export function optionsEquipement(codes: string[]) {
  return [tous, ...[...new Set(codes)].sort().map((id) => ({ id, label: libelleEquipement(id) }))];
}

interface Props {
  action: string;
  valeurs: { q?: string; type?: string; capacite?: string; equipement?: string; pmr?: boolean; site?: string };
  /** Sites de l'établissement : ajoute le filtre par site. */
  sites?: { id: string; label: string }[];
  equipements: string[];
  /** Champs supplémentaires (date, heures) en tête du formulaire. */
  avant?: React.ReactNode;
  q?: boolean;
}

/**
 * Formulaire de filtres en GET : fonctionne sans JavaScript et l'état se lit dans l'adresse.
 * Une seule ligne pour l'essentiel (créneau, capacité, recherche) ; type, équipement, site et accessibilité
 * sont repliés sous « Plus de critères », ouvert d'office dès qu'un de ces critères est actif.
 */
export function Filtres({ action, valeurs, equipements, avant, q = true, sites }: Props) {
  const actifs = [valeurs.type && valeurs.type !== "tous", valeurs.equipement && valeurs.equipement !== "tous", valeurs.site && valeurs.site !== "tous", valeurs.pmr].filter(Boolean).length;
  return (
    <form method="get" action={action} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-end gap-3">
        {avant}
        {q ? <div className="min-w-56 flex-1"><TextField label="Code ou nom" name="q" defaultValue={valeurs.q} /></div> : null}
        <div className="w-40"><TextField label="Capacité minimale" name="capacite" type="number" inputMode="numeric" defaultValue={valeurs.capacite} /></div>
        <Button type="submit">
          <Search aria-hidden className="size-4" />
          Rechercher
        </Button>
      </div>
      <details open={actifs > 0}>
        <summary className="inline-flex min-h-6 items-center">Plus de critères{actifs ? ` (${actifs} actif${actifs > 1 ? "s" : ""})` : ""}</summary>
        <div className="mt-3 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Select label="Type de salle" name="type" options={optionsType()} defaultSelectedKey={valeurs.type ?? "tous"} />
            <Select label="Équipement" name="equipement" options={optionsEquipement(equipements)} defaultSelectedKey={valeurs.equipement ?? "tous"} />
            {sites && sites.length > 0 ? <Select label="Site" name="site" options={[tous, ...sites]} defaultSelectedKey={valeurs.site ?? "tous"} /> : null}
          </div>
          <Checkbox name="pmr" value="1" defaultSelected={valeurs.pmr}>
            Accessible aux personnes à mobilité réduite uniquement
          </Checkbox>
        </div>
      </details>
    </form>
  );
}
