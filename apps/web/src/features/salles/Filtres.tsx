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

/** Formulaire de filtres en GET : fonctionne sans JavaScript et l'état se lit dans l'adresse. */
export function Filtres({ action, valeurs, equipements, avant, q = true, sites }: Props) {
  return (
    <form method="get" action={action} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      {avant}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {q ? <TextField label="Code ou nom" name="q" defaultValue={valeurs.q} /> : null}
        <Select label="Type de salle" name="type" options={optionsType()} defaultSelectedKey={valeurs.type ?? "tous"} />
        <TextField label="Capacité minimale" name="capacite" type="number" inputMode="numeric" defaultValue={valeurs.capacite} />
        <Select label="Équipement" name="equipement" options={optionsEquipement(equipements)} defaultSelectedKey={valeurs.equipement ?? "tous"} />
        {sites && sites.length > 0 ? <Select label="Site" name="site" options={[tous, ...sites]} defaultSelectedKey={valeurs.site ?? "tous"} /> : null}
      </div>
      <Checkbox name="pmr" value="1" defaultSelected={valeurs.pmr}>
        Accessible aux personnes à mobilité réduite uniquement
      </Checkbox>
      <div>
        <Button type="submit">
          <Search aria-hidden className="size-4" />
          Rechercher
        </Button>
      </div>
    </form>
  );
}
