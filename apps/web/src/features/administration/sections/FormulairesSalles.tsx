import { libellesBlocage } from "@/features/salles/libelles";
import { Select, TextArea, TextField } from "@/ui";
import { creerBlocage, enregistrerSite, enregistrerTrajet } from "../actions";
import { FormAction } from "../commun/FormAction";

export function FormulaireBlocage({ salles }: { salles: { id: string; code: string; name: string }[] }) {
  return (
    <FormAction action={creerBlocage} submitLabel="Bloquer la salle">
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Salle" name="salleId" isRequired options={salles.map((s) => ({ id: s.id, label: `${s.code} – ${s.name}` }))} />
        <Select label="Type de blocage" name="kind" isRequired defaultSelectedKey="TRAVAUX" options={Object.entries(libellesBlocage).map(([id, label]) => ({ id, label }))} />
        <TextField label="Date de début" name="dateDebut" type="date" isRequired />
        <TextField label="Heure de début" name="heureDebut" type="time" isRequired defaultValue="08:00" />
        <TextField label="Date de fin" name="dateFin" type="date" isRequired />
        <TextField label="Heure de fin" name="heureFin" type="time" isRequired defaultValue="18:00" />
      </div>
      <TextArea label="Motif" name="motif" isRequired rows={2} description="Entre 5 et 200 caractères. Les séances et réservations impactées sont listées après l’enregistrement." />
    </FormAction>
  );
}

export interface SiteEditable {
  id?: string;
  code?: string;
  nom?: string;
  adresse?: string | null;
}

export function FormulaireSite({ site }: { site?: SiteEditable }) {
  return (
    <FormAction action={enregistrerSite} submitLabel={site?.id ? "Enregistrer le site" : "Créer le site"}>
      {site?.id ? <input type="hidden" name="id" value={site.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Code" name="code" isRequired defaultValue={site?.code} description="1 à 12 caractères, unique." />
        <TextField label="Nom" name="nom" isRequired defaultValue={site?.nom} />
      </div>
      <TextField label="Adresse" name="adresse" defaultValue={site?.adresse ?? ""} />
    </FormAction>
  );
}

export function FormulaireTrajet({ sites }: { sites: { id: string; name: string }[] }) {
  const options = sites.map((s) => ({ id: s.id, label: s.name }));
  return (
    <FormAction action={enregistrerTrajet} submitLabel="Enregistrer le trajet">
      <div className="grid gap-4 sm:grid-cols-3">
        <Select label="Premier site" name="deId" isRequired options={options} />
        <Select label="Second site" name="versId" isRequired options={options} />
        <TextField label="Temps de trajet (minutes)" name="minutes" type="number" inputMode="numeric" isRequired description="Le même dans les deux sens. Un trajet existant est mis à jour." />
      </div>
    </FormAction>
  );
}
