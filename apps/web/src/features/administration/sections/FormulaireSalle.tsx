import { libellesModeReservation } from "@/features/salles/libelles";
import { Checkbox, Select, TextField } from "@/ui";
import { enregistrerSalle } from "../actions";
import { FormAction } from "../commun/FormAction";

export interface ReglePartageEditable {
  mode: string;
  priorite: number;
}

export interface SalleEditable {
  id?: string;
  code?: string;
  nom?: string;
  batiment?: string | null;
  siteId?: string | null;
  capacite?: number;
  type?: string;
  equipements?: string[];
  pmr?: boolean;
  proprietaire?: string | null;
  partages?: string[];
  /** Règle de partage actuelle par département. */
  regles?: Record<string, ReglePartageEditable>;
}

const types = [
  { id: "AMPHI", label: "Amphithéâtre" },
  { id: "SALLE_TD", label: "Salle de TD" },
  { id: "SALLE_INFO", label: "Salle informatique" },
  { id: "LABO", label: "Laboratoire" },
  { id: "STUDIO", label: "Studio" },
  { id: "AUTRE", label: "Autre" },
];

const modes = Object.entries(libellesModeReservation).map(([id, label]) => ({ id, label }));

/** Mode de réservation et priorité d'un département sur la salle (RoomDepartment.bookingMode et priority). */
function ReglePartage({ dep, regle, titre }: { dep: { id: string; name: string }; regle?: ReglePartageEditable; titre?: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Select
        label={titre ?? `Réservations de ${dep.name}`}
        name={`mode_${dep.id}`}
        options={modes}
        defaultSelectedKey={regle?.mode ?? "MANUELLE"}
        description="Comment sont traitées les demandes de ce département sur la salle."
      />
      <TextField
        label={`Priorité de ${dep.name}`}
        name={`priorite_${dep.id}`}
        type="number"
        inputMode="numeric"
        defaultValue={String(regle?.priorite ?? 0)}
        description="De 0 à 100 : le plus grand passe en premier."
      />
    </div>
  );
}

/** Création et modification d'une salle : mêmes champs, `salle.id` présent pour une modification. */
export function FormulaireSalle({
  salle,
  departements,
  sites,
  imposee,
}: {
  salle?: SalleEditable;
  departements: { id: string; name: string }[];
  sites: { id: string; name: string }[];
  /** Identifiant du département imposé (responsable EDT, chef de département), sinon null. */
  imposee: string | null;
}) {
  const proprio = departements.find((d) => d.id === imposee);
  return (
    <FormAction action={enregistrerSalle} submitLabel={salle?.id ? "Enregistrer la salle" : "Créer la salle"}>
      {salle?.id ? <input type="hidden" name="id" value={salle.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Code" name="code" isRequired defaultValue={salle?.code} description="1 à 12 caractères, unique." />
        <TextField label="Nom" name="nom" isRequired defaultValue={salle?.nom} />
        {imposee && salle?.id ? null : (
          <Select
            label="Site"
            name="siteId"
            defaultSelectedKey={salle?.siteId ?? "aucun"}
            options={[{ id: "aucun", label: "Non renseigné" }, ...sites.map((s) => ({ id: s.id, label: s.name }))]}
          />
        )}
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
      {imposee ? (
        proprio ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-sm font-medium">Règle de réservation de votre département</legend>
            <ReglePartage dep={proprio} regle={salle?.regles?.[proprio.id] ?? { mode: "AUTOMATIQUE", priorite: 0 }} />
          </fieldset>
        ) : null
      ) : (
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 text-sm font-medium">Départements qui peuvent utiliser la salle, et règle de partage de chacun</legend>
          {departements.map((d) => (
            <div key={d.id} className="flex flex-col gap-2 rounded-md border border-border p-3">
              <Checkbox name="partages" value={d.id} defaultSelected={salle?.partages?.includes(d.id)}>
                {d.name}
              </Checkbox>
              <ReglePartage dep={d} regle={salle?.regles?.[d.id]} titre={`Mode de réservation de ${d.name}`} />
            </div>
          ))}
        </fieldset>
      )}
    </FormAction>
  );
}
