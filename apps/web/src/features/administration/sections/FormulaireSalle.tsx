import { Checkbox, Select, TextField } from "@/ui";
import { enregistrerSalle } from "../actions";
import { FormAction } from "../commun/FormAction";

export interface SalleEditable {
  id?: string;
  code?: string;
  nom?: string;
  batiment?: string | null;
  capacite?: number;
  type?: string;
  equipements?: string[];
  pmr?: boolean;
  proprietaire?: string | null;
  partages?: string[];
}

const types = [
  { id: "AMPHI", label: "Amphithéâtre" },
  { id: "SALLE_TD", label: "Salle de TD" },
  { id: "SALLE_INFO", label: "Salle informatique" },
  { id: "LABO", label: "Laboratoire" },
  { id: "STUDIO", label: "Studio" },
  { id: "AUTRE", label: "Autre" },
];

/** Création et modification d'une salle : mêmes champs, `salle.id` présent pour une modification. */
export function FormulaireSalle({ salle, departements, imposee }: { salle?: SalleEditable; departements: { id: string; name: string }[]; imposee: boolean }) {
  return (
    <FormAction action={enregistrerSalle} submitLabel={salle?.id ? "Enregistrer la salle" : "Créer la salle"}>
      {salle?.id ? <input type="hidden" name="id" value={salle.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Code" name="code" isRequired defaultValue={salle?.code} description="1 à 12 caractères, unique." />
        <TextField label="Nom" name="nom" isRequired defaultValue={salle?.nom} />
        <TextField label="Bâtiment" name="batiment" defaultValue={salle?.batiment ?? ""} />
        <TextField label="Capacité (places)" name="capacite" type="number" inputMode="numeric" isRequired defaultValue={salle?.capacite ? String(salle.capacite) : ""} />
        <Select label="Type" name="type" isRequired options={types} defaultSelectedKey={salle?.type} />
        <TextField label="Équipements" name="equipements" defaultValue={salle?.equipements?.join(", ")} description="Séparés par des virgules : videoprojecteur, postes-pc…" />
        {imposee ? null : (
          <Select
            label="Département propriétaire"
            name="proprietaire"
            defaultSelectedKey={salle?.proprietaire ?? "aucun"}
            options={[{ id: "aucun", label: "Aucun" }, ...departements.map((d) => ({ id: d.id, label: d.name }))]}
          />
        )}
      </div>
      <Checkbox name="pmr" defaultSelected={salle?.pmr}>
        Accessible aux personnes à mobilité réduite
      </Checkbox>
      {imposee ? null : (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Départements qui peuvent utiliser la salle</legend>
          {departements.map((d) => (
            <Checkbox key={d.id} name="partages" value={d.id} defaultSelected={salle?.partages?.includes(d.id)}>
              {d.name}
            </Checkbox>
          ))}
        </fieldset>
      )}
    </FormAction>
  );
}
